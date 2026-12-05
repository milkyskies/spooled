import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { BunHttpServer } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Logger, Option, Redacted, References, Schema } from "effect"
import { McpProtocol, McpServer, Tool, Toolkit } from "effect/ai"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { ApiKey, ApiKeyId } from "../../domain/models/api-key"
import { ApiKeyName } from "../../domain/models/values"
import { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import { hashApiKey } from "../../domain/services/api-key-secrets"
import { CurrentActor } from "../../domain/services/current-actor"
import { apiKeyAuthLive } from "./api-key-auth"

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
	HttpRouter.add("GET", "/api/print-files/:id", ok),
	HttpRouter.add("GET", "/api/print-files/:id/:name", ok),
	WhoAmIToolsLive,
)

// A directory that does not exist stands for a frontend that was never built.
const unbuilt = "/no-frontend-here"

const appRoutes = (frontendRoot: string) =>
	Layer.mergeAll(Routes, apiKeyAuthLive(frontendRoot)).pipe(
		Layer.provide(InMemoryApiKeyRepository),
		Layer.provide(BunHttpServer.layerHttpServices),
	)

const builtFrontend = Effect.acquireRelease(
	Effect.sync(() => {
		const root = mkdtempSync(join(tmpdir(), "spooled-web-"))
		const dist = join(root, "dist")
		mkdirSync(join(dist, "assets"), { recursive: true })
		writeFileSync(join(dist, "index.html"), "<!doctype html>app")
		writeFileSync(join(dist, "assets", "app.js"), "run()")
		writeFileSync(join(root, "secret.txt"), "outside")

		return { root, dist }
	}),
	({ root }) => Effect.sync(() => rmSync(root, { recursive: true, force: true })),
)

const makeServer = (logged: Array<Record<string, unknown>> = [], frontendRoot = unbuilt) =>
	Effect.acquireRelease(
		Effect.sync(() =>
			HttpRouter.toWebHandler(
				appRoutes(frontendRoot).pipe(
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
	it.effect(
		"refuses a missing, unknown or revoked key with the same 401 and KeyRefused failure",
		() =>
			Effect.gen(function* () {
				const send = yield* makeServer()

				for (const headers of [{}, bearer("spk_unknown"), bearer(revokedKey)]) {
					for (const path of ["/api/designs", "/mcp", "/api/no-such-route"]) {
						const response = yield* send(path, { headers })

						expect(response.status).toBe(401)
						expect(yield* Effect.promise(() => response.json())).toMatchObject({
							kind: "KeyRefused",
							retry: "after-fix",
						})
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

	it.effect("opens a print file's signed link, with or without the plate's file name", () =>
		Effect.gen(function* () {
			const send = yield* makeServer()
			const file = "/api/print-files/0f3c2a1e-5b6d-4c7e-8f90-1a2b3c4d5e6f"

			expect((yield* send(`${file}?expires=1&signature=ab`)).status).toBe(200)
			expect((yield* send(`${file}/hook_coupon.3mf?expires=1&signature=ab`)).status).toBe(200)

			for (const path of [`${file}/hook coupon.3mf`, `${file}/hook.gcode`, `${file}/a/b.3mf`]) {
				expect((yield* send(path)).status).toBe(401)
			}
		}),
	)

	it.effect("serves the built frontend without a key, with index.html for a deep link", () =>
		Effect.gen(function* () {
			const { dist } = yield* builtFrontend
			const send = yield* makeServer([], dist)
			const body = (path: string, init?: RequestInit) =>
				send(path, init).pipe(Effect.flatMap((response) => Effect.promise(() => response.text())))

			for (const path of ["/", "/queue", "/orders/a.b?tab=1", "/assets", "/index.html/x"]) {
				expect(yield* body(path)).toBe("<!doctype html>app")
			}

			expect(yield* body("/assets/app.js")).toBe("run()")
			expect(yield* body("/..%2Fsecret.txt")).toBe("<!doctype html>app")
		}),
	)

	it.effect("keeps the API and MCP behind the key when a frontend is built", () =>
		Effect.gen(function* () {
			const { dist } = yield* builtFrontend
			const send = yield* makeServer([], dist)

			for (const path of [
				"/api",
				"/api/designs",
				"/api/unknown",
				"/mcp",
				"//api/designs",
				"/API/designs",
				"/%61pi/designs",
				"/api%2Fdesigns",
				"/api;x",
				"/%",
			]) {
				expect((yield* send(path)).status).toBe(401)
			}

			expect((yield* send("/queue", { method: "POST" })).status).toBe(401)
			expect((yield* send("/api/unknown", { headers: bearer(activeKey) })).status).toBe(404)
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
