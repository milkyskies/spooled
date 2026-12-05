import { BunHttpServer } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Ref, Schema } from "effect"
import { HttpRouter } from "effect/http"
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import {
	AddQueueEntryInput,
	PLATE_REQUIRED_MESSAGE,
} from "../../application/use-case/add-queue-entry"
import { memoryFailureLog } from "../../application/use-case/fake-failure-log"
import { Failure, failureOf } from "../../domain/models/failure"
import { failureSamples } from "../../domain/models/failure-samples"
import type { FailureEntry } from "../../domain/services/failure-log"
import { Api } from "./api"
import { FailureResponses, FailureResponsesLive, httpFailure, statusOf } from "./http-failure"

const ProbeApi = HttpApi.make("probe")
	.add(
		HttpApiGroup.make("probe").add(
			HttpApiEndpoint.get("fail", "/fail/:index", {
				params: { index: Schema.NumberFromString },
				success: Schema.String,
			}),
			HttpApiEndpoint.post("count", "/count", {
				payload: Schema.Struct({ count: Schema.Int }),
				success: Schema.Int,
			}),
			HttpApiEndpoint.get("bug", "/bug", { success: Schema.String }),
			HttpApiEndpoint.post("queue", "/queue", {
				payload: AddQueueEntryInput,
				success: Schema.String,
			}),
		),
	)
	.middleware(FailureResponses)

const ProbeHandlers = HttpApiBuilder.group(ProbeApi, "probe", (handlers) =>
	handlers
		.handle("fail", ({ params }) =>
			Effect.suspend(() => {
				const sample = failureSamples[params.index]

				return sample === undefined ? Effect.succeed("no sample") : Effect.fail(httpFailure(sample))
			}),
		)
		.handle("count", ({ payload }) => Effect.succeed(payload.count))
		.handle("bug", () => Effect.die(new Error("a bug in the handler")))
		.handle("queue", () => Effect.succeed("queued")),
)

const makeServer = Effect.gen(function* () {
	const logged = yield* Ref.make<ReadonlyArray<FailureEntry>>([])
	const routes = HttpApiBuilder.layer(ProbeApi).pipe(
		Layer.provide(ProbeHandlers),
		Layer.provide(FailureResponsesLive),
		Layer.provide(memoryFailureLog(logged)),
		Layer.provide(BunHttpServer.layerHttpServices),
	)
	const server = yield* Effect.acquireRelease(
		Effect.sync(() => HttpRouter.toWebHandler(routes, { disableLogger: true })),
		(handler) => Effect.promise(() => handler.dispose()),
	)
	const send = (path: string, init?: RequestInit) =>
		Effect.promise(async () => {
			const response = await server.handler(new Request(`http://localhost${path}`, init))

			return { status: response.status, body: await response.json() }
		})

	return { send, logged }
})

const decodeFailure = Schema.decodeUnknownSync(Failure)

// The answer is JSON, so the expected failure goes through JSON too.
const overTheWire = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

describe("HTTP failure answers", () => {
	it.effect.each(failureSamples.map((sample, index) => [sample._tag, index, sample] as const))(
		"answers %s with its category's status and the same Failure the failure model gives",
		([_kind, index, sample]) =>
			Effect.gen(function* () {
				const { send, logged } = yield* makeServer
				const { status, body } = yield* send(`/fail/${index}`)

				expect(status).toBe(statusOf[sample.category])
				expect(decodeFailure(body)).toStrictEqual(overTheWire(failureOf(sample)))

				const kept = yield* Ref.get(logged)
				const looked =
					sample.category === "broken" ||
					sample.category === "upstream" ||
					sample.category === "unavailable"

				expect(kept.map(({ failure }) => failure.kind)).toStrictEqual(
					looked ? [failureOf(sample).kind] : [],
				)
			}).pipe(Effect.scoped),
	)

	it.effect("answers a body it cannot read with a BadRequest failure", () =>
		Effect.gen(function* () {
			const { send, logged } = yield* makeServer
			const { status, body } = yield* send("/count", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ count: "three" }),
			})

			expect(status).toBe(400)
			expect(decodeFailure(body)).toMatchObject({ kind: "BadRequest", retry: "after-fix" })
			expect(yield* Ref.get(logged)).toStrictEqual([])
		}).pipe(Effect.scoped),
	)

	it.effect("answers a queue entry without a plate with a BadRequest that says why", () =>
		Effect.gen(function* () {
			const { send } = yield* makeServer
			const { status, body } = yield* send("/queue", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ purpose: "personal", label: "x" }),
			})
			const failure = decodeFailure(body)

			expect(status).toBe(400)
			expect(failure.kind).toBe("BadRequest")
			expect(String(failure.detail?.issue)).toContain(PLATE_REQUIRED_MESSAGE)
		}).pipe(Effect.scoped),
	)

	it.effect("answers a defect with a Bug failure and keeps it in the failure log", () =>
		Effect.gen(function* () {
			const { send, logged } = yield* makeServer
			const { status, body } = yield* send("/bug")

			expect(status).toBe(500)
			expect(decodeFailure(body)).toMatchObject({ kind: "Bug", retry: "after-fix" })

			const [kept] = yield* Ref.get(logged)

			expect(kept?.source).toBe("http")
			expect(kept?.context).toStrictEqual({ endpoint: "bug", method: "GET", path: "/bug" })
			expect(String(kept?.failure.detail?.cause)).toContain("a bug in the handler")
		}).pipe(Effect.scoped),
	)

	it("declares the Failure answers on every endpoint of spooled's API", () => {
		const spec = OpenApi.fromApi(Api)
		const statuses = Object.values(statusOf).map(String)

		for (const [path, item] of Object.entries(spec.paths)) {
			for (const operation of [item.get, item.post, item.put, item.patch, item.delete]) {
				if (operation === undefined) continue

				expect(Object.keys(operation.responses), path).toEqual(expect.arrayContaining(statuses))
			}
		}
	})
})
