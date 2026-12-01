import { execFileSync } from "node:child_process"
import { createECDH, randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import type { IncomingHttpHeaders } from "node:http"
import { createServer } from "node:https"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Option, Redacted, Result } from "effect"
import { afterAll, beforeAll } from "vitest"
import { generateVAPIDKeys } from "web-push"
import { AlertPhoneId, PhoneSubscription, PushEndpoint } from "../../domain/models/alert-phone"
import { AlertChannel } from "../../domain/services/alert-channel"
import { isPublicAddress } from "./public-address"
import { type PushNetwork, postToPush } from "./push-request"
import { AlertChannelLive, webPushChannel } from "./web-push-channel"

// A certificate for the fake push service, made as the tests start so that no key is committed.
const makeCertificate = () => {
	const folder = mkdtempSync(join(tmpdir(), "spooled-push-"))
	const keyFile = join(folder, "key.pem")
	const certificateFile = join(folder, "cert.pem")

	execFileSync(
		"openssl",
		[
			...["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1"],
			...["-keyout", keyFile, "-out", certificateFile],
			...["-subj", "/CN=push.example.test"],
			...["-addext", "subjectAltName=DNS:push.example.test"],
		],
		{ stdio: "ignore" },
	)

	const certificate = {
		key: readFileSync(keyFile, "utf8"),
		cert: readFileSync(certificateFile, "utf8"),
	}

	rmSync(folder, { recursive: true })

	return certificate
}

type Received = { readonly path: string; readonly headers: IncomingHttpHeaders; body: Buffer }

const received: Array<Received> = []
let status = 201
let port = 0
let certificate = ""
let close = () => {}

beforeAll(async () => {
	const made = makeCertificate()
	const server = createServer(made, (request, response) => {
		const chunks: Array<Buffer> = []

		request.on("data", (chunk: Buffer) => chunks.push(chunk))
		request.on("end", () => {
			received.push({
				path: request.url ?? "",
				headers: request.headers,
				body: Buffer.concat(chunks),
			})
			response.writeHead(status, { location: "https://push.example.test/elsewhere" })
			response.end()
		})
	})

	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))

	const address = server.address()

	port = typeof address === "object" && address !== null ? address.port : 0
	certificate = made.cert
	close = () => server.close()
})

afterAll(() => close())

const thisMachine = () => Promise.resolve([{ address: "127.0.0.1", family: 4 }])

const network = (changes: Partial<PushNetwork> = {}): PushNetwork => ({
	resolve: thisMachine,
	allows: () => true,
	certificateAuthority: Option.some(certificate),
	port: Option.some(port),
	...changes,
})

const subscriber = createECDH("prime256v1")

const phone = (host = "push.example.test") =>
	new PhoneSubscription({
		id: AlertPhoneId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
		label: "Phone",
		createdAt: new Date(0),
		endpoint: PushEndpoint.make(`https://${host}/send/abc?token=def`),
		keys: {
			p256dh: subscriber.generateKeys().toString("base64url"),
			auth: randomBytes(16).toString("base64url"),
		},
	})

const vapid = generateVAPIDKeys()

const keys = {
	publicKey: vapid.publicKey,
	privateKey: Redacted.make(vapid.privateKey),
	subject: "mailto:owner@example.com",
}

const notification = {
	title: "cable-clips finished",
	body: "2 h 14 min · 38 g",
	path: "/prints",
	tag: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11",
}

const send = (through: PushNetwork, to = phone()) =>
	Effect.suspend(() => {
		received.length = 0

		return Effect.result(webPushChannel(keys, through).send(to, notification))
	})

const failure = (retry: boolean, reason: string) =>
	Result.fail(expect.objectContaining({ _tag: "PushFailed", reason, retry }))

describe("web push", () => {
	it.live("sends a signed request whose message only the phone can read", () =>
		Effect.gen(function* () {
			status = 201

			expect(yield* send(network())).toEqual(Result.succeed(undefined))
			expect(received).toHaveLength(1)
			expect(received[0]).toMatchObject({
				path: "/send/abc?token=def",
				headers: {
					"content-encoding": "aes128gcm",
					ttl: "86400",
					urgency: "high",
					authorization: expect.stringMatching(/^vapid t=.+, k=.+$/u),
				},
			})
			expect(received[0]?.body.length).toBeGreaterThan(100)
			expect(received[0]?.body.includes("cable-clips")).toBe(false)
		}),
	)

	it.live.each([404, 410])("reports a phone the service answers %s about as gone", (answer) =>
		Effect.gen(function* () {
			status = answer

			expect(yield* send(network())).toEqual(
				Result.fail(expect.objectContaining({ _tag: "PhoneRefused" })),
			)
		}),
	)

	it.live.each([408, 429, 500, 503])("tries again after a %s", (answer) =>
		Effect.gen(function* () {
			status = answer

			expect(yield* send(network())).toEqual(failure(true, `the push service answered ${answer}`))
		}),
	)

	it.live.each([301, 302, 307, 400, 403, 413])("does not try again after a %s", (answer) =>
		Effect.gen(function* () {
			status = answer

			expect(yield* send(network())).toEqual(failure(false, `the push service answered ${answer}`))
			// A redirect is never followed.
			expect(received).toHaveLength(1)
		}),
	)

	it.live.each([
		["a private address", ["192.168.1.20"]],
		["this machine", ["127.0.0.1"]],
		["a public and a private address", ["8.8.8.8", "10.0.0.5"]],
	])("never connects to a name that resolves to %s", ([, addresses]) =>
		Effect.gen(function* () {
			const resolve = () =>
				Promise.resolve([...(addresses ?? [])].map((address) => ({ address, family: 4 })))
			const result = yield* send(network({ resolve, allows: isPublicAddress }))

			expect(result).toEqual(failure(false, "the phone's address is not a public one"))
			expect(received).toEqual([])
		}),
	)

	it.live("never connects to a private address written as numbers", () =>
		Effect.gen(function* () {
			received.length = 0

			const url = new URL("https://127.0.0.1/send")
			const posted = yield* Effect.result(
				postToPush(
					{ url, headers: {}, body: new Uint8Array() },
					network({ allows: isPublicAddress }),
				),
			)

			expect(posted).toEqual(Result.fail(expect.objectContaining({ _tag: "PrivateAddress" })))
			expect(received).toEqual([])
		}),
	)

	it.live("tries again when the name cannot be looked up", () =>
		Effect.gen(function* () {
			const resolve = () => Promise.reject(new Error("no such host"))

			expect(yield* send(network({ resolve }))).toEqual(
				failure(true, "the push service could not be reached"),
			)
		}),
	)

	it.live("sends nothing to a service that shows a certificate for another name", () =>
		Effect.gen(function* () {
			expect(yield* send(network(), phone("other.example.test"))).toEqual(
				failure(true, "the push service could not be reached"),
			)
			expect(received).toEqual([])
		}),
	)
})

const publicKeyWith = (environment: Record<string, string>) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel

		return channel.publicKey
	}).pipe(
		Effect.provide(AlertChannelLive),
		Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(environment))),
	)

describe("alert settings from the environment", () => {
	const pair = { VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey }

	it.effect("turns alerts on with both keys", () =>
		Effect.gen(function* () {
			expect(yield* publicKeyWith(pair)).toEqual(Option.some(vapid.publicKey))
		}),
	)

	it.effect.each<[string, Record<string, string>]>([
		["no keys", {}],
		["empty keys", { VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "" }],
		["the public key alone", { VAPID_PUBLIC_KEY: vapid.publicKey }],
		["a key that is not one", { ...pair, VAPID_PRIVATE_KEY: "nonsense" }],
		["a subject that is no address", { ...pair, VAPID_SUBJECT: "owner" }],
	])("leaves alerts off with %s", ([, environment]) =>
		Effect.gen(function* () {
			expect(yield* publicKeyWith(environment)).toEqual(Option.none())
		}),
	)
})
