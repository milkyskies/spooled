import { BunHttpServer } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Ref, Schema } from "effect"
import { McpProtocol, McpServer, Tool, Toolkit } from "effect/ai"
import { HttpRouter } from "effect/http"
import { memoryFailureLog } from "../../application/use-case/fake-failure-log"
import { Failure, failureOf } from "../../domain/models/failure"
import { failureSamples } from "../../domain/models/failure-samples"
import type { FailureEntry } from "../../domain/services/failure-log"
import { answerTool, currentToolMiddleware } from "./tool-failure"

const ProbeToolkit = Toolkit.make(
	Tool.make("Fail", {
		parameters: Schema.Struct({ index: Schema.Int }),
		success: Schema.String,
		failure: Failure,
	}),
	Tool.make("Bug", { success: Schema.String, failure: Failure }),
)

const ProbeToolsLive = ProbeToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<never>()

		return {
			Fail: ({ index }) =>
				Effect.suspend(() => {
					const sample = failureSamples[index]

					return sample === undefined ? Effect.succeed("no sample") : Effect.fail(sample)
				}).pipe(answerTool(services)),
			Bug: () => Effect.die(new Error("a bug in the tool")).pipe(answerTool(services)),
		}
	}),
)

const RpcResult = Schema.Struct({
	result: Schema.Struct({
		isError: Schema.Boolean,
		content: Schema.Tuple([Schema.Struct({ type: Schema.Literal("text"), text: Schema.String })]),
	}),
})

const decodeResult = Schema.decodeUnknownSync(RpcResult)
const decodeFailure = Schema.decodeUnknownSync(Schema.fromJsonString(Failure))

const makeServer = Effect.gen(function* () {
	const logged = yield* Ref.make<ReadonlyArray<FailureEntry>>([])
	const routes = Layer.mergeAll(McpServer.toolkit(ProbeToolkit), currentToolMiddleware).pipe(
		Layer.provide(ProbeToolsLive),
		Layer.provide(memoryFailureLog(logged)),
		Layer.provide(
			McpServer.layerHttp({
				name: "probe",
				version: "0.0.0",
				protocols: [McpProtocol.v2025_11_25],
				path: "/mcp",
			}),
		),
		Layer.provide(BunHttpServer.layerHttpServices),
	)
	const server = yield* Effect.acquireRelease(
		Effect.sync(() => HttpRouter.toWebHandler(routes, { disableLogger: true })),
		(handler) => Effect.promise(() => handler.dispose()),
	)
	const post = (session: string, body: unknown) =>
		Effect.promise(() =>
			server.handler(
				new Request("http://localhost/mcp", {
					method: "POST",
					headers: {
						"content-type": "application/json",
						accept: "application/json, text/event-stream",
						...(session === "" ? {} : { "mcp-session-id": session }),
					},
					body: JSON.stringify(body),
				}),
			),
		)
	const opened = yield* post("", {
		jsonrpc: "2.0",
		id: 1,
		method: "initialize",
		params: {
			protocolVersion: "2025-11-25",
			capabilities: {},
			clientInfo: { name: "test", version: "0.0.0" },
		},
	})
	const session = opened.headers.get("mcp-session-id") ?? ""
	const call = (name: string, args: unknown) =>
		post(session, {
			jsonrpc: "2.0",
			id: 2,
			method: "tools/call",
			params: { name, arguments: args },
		}).pipe(
			Effect.flatMap((response) => Effect.promise(() => response.json())),
			Effect.map(decodeResult),
		)

	return { call, logged }
})

// The answer is JSON, so the expected failure goes through JSON too.
const overTheWire = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

describe("MCP failure answers", () => {
	it.effect.each(failureSamples.map((sample, index) => [sample._tag, index, sample] as const))(
		"answers %s as an error result whose text is the same Failure HTTP answers with",
		([_kind, index, sample]) =>
			Effect.gen(function* () {
				const { call, logged } = yield* makeServer
				const { result } = yield* call("Fail", { index })

				expect(result.isError).toBe(true)
				expect(decodeFailure(result.content[0].text)).toStrictEqual(overTheWire(failureOf(sample)))

				const kept = yield* Ref.get(logged)
				const looked =
					sample.category === "broken" ||
					sample.category === "upstream" ||
					sample.category === "unavailable"

				expect(
					kept.map(({ source, context, failure }) => [source, context, failure.kind]),
				).toStrictEqual(looked ? [["mcp", { tool: "Fail" }, failureOf(sample).kind]] : [])
			}).pipe(Effect.scoped),
	)

	it.effect("answers a defect with a Bug failure, not a bare internal error, and keeps it", () =>
		Effect.gen(function* () {
			const { call, logged } = yield* makeServer
			const { result } = yield* call("Bug", {})

			expect(result.isError).toBe(true)
			expect(decodeFailure(result.content[0].text)).toMatchObject({
				kind: "Bug",
				retry: "after-fix",
			})

			const [kept] = yield* Ref.get(logged)

			expect(kept?.context).toStrictEqual({ tool: "Bug" })
			expect(String(kept?.failure.detail?.cause)).toContain("a bug in the tool")
		}).pipe(Effect.scoped),
	)
})
