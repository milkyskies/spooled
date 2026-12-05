import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Logger } from "effect"
import { afterAll, beforeAll } from "vitest"
import { ErrorInbox, type ErrorReport } from "../../domain/services/error-inbox"
import { ErrorInboxLive } from "./error-inbox-live"

// The inbox is optional: unset, nothing is sent and nothing is logged as an error. Set, a failed send is logged and never fails the caller.

const received: Array<unknown> = []
let server: ReturnType<typeof Bun.serve> | undefined
let base = ""

beforeAll(() => {
	server = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		fetch: async (request) => {
			received.push(await request.json())

			return new URL(request.url).pathname === "/broken"
				? new Response("no", { status: 500 })
				: Response.json({ ok: true }, { status: 202 })
		},
	})
	base = `http://127.0.0.1:${server.port}`
})

afterAll(() => {
	server?.stop(true)
})

const TOKEN = "inbox-test-token-0123456789abcdef"

const report: ErrorReport = {
	project: "spooled",
	eventId: "evt-live",
	fingerprint: "driver:BadRequest:pause",
	kind: "BadRequest",
	message: "Studio shows Resume",
}

const withEnv = (env: Record<string, string>, logs: Array<string>) =>
	ErrorInboxLive.pipe(
		Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env))),
		Layer.provideMerge(
			Logger.layer([
				Logger.make(({ logLevel, message }) => {
					logs.push(`${logLevel} ${JSON.stringify(message)}`)
				}),
			]),
		),
	)

const send = Effect.gen(function* () {
	const inbox = yield* ErrorInbox

	yield* inbox.report(report)
})

describe("ErrorInboxLive", () => {
	it.live("sends nothing and logs no error when the address or token is unset", () =>
		Effect.gen(function* () {
			const before = received.length

			for (const env of [
				{},
				{ ERROR_INBOX_URL: `${base}/errors` },
				{ ERROR_INBOX_TOKEN: TOKEN },
				{ ERROR_INBOX_URL: "", ERROR_INBOX_TOKEN: "" },
			]) {
				const logs: Array<string> = []
				yield* send.pipe(Effect.provide(withEnv(env, logs)))
				expect(logs.filter((line) => /Error|Warn/.test(line))).toEqual([])
			}

			expect(received.length).toBe(before)
		}),
	)

	it.live("posts the report when both are set", () =>
		Effect.gen(function* () {
			const logs: Array<string> = []
			yield* send.pipe(
				Effect.provide(
					withEnv({ ERROR_INBOX_URL: `${base}/errors`, ERROR_INBOX_TOKEN: TOKEN }, logs),
				),
			)

			expect(received.at(-1)).toEqual(report)
		}),
	)

	it.live("logs a failed send without the token, and succeeds anyway", () =>
		Effect.gen(function* () {
			const logs: Array<string> = []
			yield* send.pipe(
				Effect.provide(
					withEnv({ ERROR_INBOX_URL: `${base}/broken`, ERROR_INBOX_TOKEN: TOKEN }, logs),
				),
			)

			expect(logs.some((line) => line.includes("500"))).toBe(true)
			expect(logs.join("\n")).not.toContain(TOKEN)
		}),
	)
})
