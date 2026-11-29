import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Logger, Option, Redacted, References, Schema } from "effect"
import { McpProtocol, McpServer, Tool, Toolkit } from "effect/ai"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { ApiKey, ApiKeyId } from "../../domain/models/api-key"
import { ApiKeyName } from "../../domain/models/values"
import { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import { hashApiKey } from "../../domain/services/api-key-secrets"
import { CurrentActor } from "../../domain/services/current-actor"
import { ApiKeyAuthLive } from "./api-key-auth"

const activeKey = "spk_active"
const revokedKey = "spk_revoked"

const storedKey = (name: string, key: string, revokedAt: Option.Option<Date>) =>
	new ApiKey({
		id: ApiKeyId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
		name: ApiKeyName.make(name),
		keyHash: hashApiKey(Redacted.make(key)),
		revokedAt,
		lastUsedAt: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const unused = () => Effect.die("not used")

const InMemoryApiKeyRepository = Layer.succeed(ApiKeyRepository, {
	findAll: () =>
		Effect.succeed([
			storedKey("muse", revokedKey, Option.some(new Date(0))),
			storedKey("moss", activeKey, Option.none()),
		]),
	markUsed: () => Effect.void,
	issue: unused,
	revoke: unused,
})

const WhoAmIToolkit = Toolkit.make(
	Tool.make("WhoAmI", { success: Schema.Struct({ name: Schema.String }) }),
)

const WhoAmIToolsLive = McpServer.toolkit(WhoAmIToolkit).pipe(
	Layer.provide(
		WhoAmIToolkit.toLayer({
			WhoAmI: () => CurrentActor.pipe(Effect.map(({ name }) => ({ name }))),
		}),
	),
	Layer.provide(
		McpServer.layerHttp({
			name: "test",
			version: "0.0.0",
			protocols: [McpProtocol.v2025_11_25],
			path: "/mcp",
		}),
	),
)

const ok = HttpServerResponse.text("ok")

const Routes = Layer.mergeAll(
	HttpRouter.add("GET", "/api/health", ok),
	HttpRouter.add("POST", "/api/health", ok),
	HttpRouter.add("GET", "/api/docs", ok),
	HttpRouter.add("GET", "/api/designs", ok),
	WhoAmIToolsLive,
	ApiKeyAuthLive,
).pipe(Layer.provide(InMemoryApiKeyRepository))

const makeServer = (logged: Array<Record<string, unknown>> = []) =>
	Effect.acquireRelease(
		Effect.sync(() =>
			HttpRouter.toWebHandler(
				Routes.pipe(
					Layer.provideMerge(
						Logger.layer([
							Logger.make(({ fiber }) => {
								logged.push({ ...fiber.getRef(References.CurrentLogAnnotations) })
							}),
						]),
					),
				),
			),
		),
		(server) => Effect.promise(() => server.dispose()),
	).pipe(
		Effect.map(
			(server) => (path: string, init?: RequestInit) =>
				Effect.promise(() => server.handler(new Request(`http://localhost${path}`, init))),
		),
	)

const bearer = (key: string) => ({ authorization: `Bearer ${key}` })

describe("API key authentication", () => {
	it.effect("refuses a missing, unknown or revoked key with the same empty 401", () =>
		Effect.gen(function* () {
			const send = yield* makeServer()

			for (const headers of [{}, bearer("spk_unknown"), bearer(revokedKey)]) {
				for (const path of ["/api/designs", "/mcp", "/api/no-such-route"]) {
					const response = yield* send(path, { headers })

					expect(response.status).toBe(401)
					expect(yield* Effect.promise(() => response.text())).toBe("")
				}
			}

			const allowed = yield* send("/api/designs", { headers: bearer(activeKey) })

			expect(allowed.status).toBe(200)
		}),
	)

	it.effect("opens only the listed GET paths, spelled exactly", () =>
		Effect.gen(function* () {
			const send = yield* makeServer()

			expect((yield* send("/api/health")).status).toBe(200)
			expect((yield* send("/api/docs?theme=dark")).status).toBe(200)
			expect((yield* send("/api/health", { method: "POST" })).status).toBe(401)

			for (const path of ["/api/docs/", "//api/docs", "/API/designs", "/%61pi/designs"]) {
				expect((yield* send(path)).status).toBe(401)
			}
		}),
	)

	it.effect("names the key to an MCP tool and on the access log line", () => {
		const logged: Array<Record<string, unknown>> = []

		return Effect.gen(function* () {
			const send = yield* makeServer(logged)
			const rpc = (body: unknown, session: Record<string, string> = {}) =>
				send("/mcp", {
					method: "POST",
					headers: {
						...bearer(activeKey),
						...session,
						"content-type": "application/json",
						accept: "application/json, text/event-stream",
					},
					body: JSON.stringify(body),
				})

			const initialized = yield* rpc({
				jsonrpc: "2.0",
				id: 1,
				method: "initialize",
				params: {
					protocolVersion: "2025-11-25",
					capabilities: {},
					clientInfo: { name: "test", version: "0.0.0" },
				},
			})
			const called = yield* rpc(
				{ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "WhoAmI", arguments: {} } },
				{ "mcp-session-id": initialized.headers.get("mcp-session-id") ?? "" },
			)

			expect(yield* Effect.promise(() => called.text())).toContain('"name":"moss"')
			expect(logged.at(-1)).toMatchObject({ actor: "moss", "http.status": 200 })
		})
	})
})
