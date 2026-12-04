import { BunHttpServer } from "@effect/platform-bun"
import { Effect, Layer, Option, Redacted } from "effect"
import { HttpRouter } from "effect/http"
import { FailureLogLive } from "../../application/use-case/failure-log"
import { ApiKey, ApiKeyId } from "../../domain/models/api-key"
import { ApiKeyName } from "../../domain/models/values"
import { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import { hashApiKey } from "../../domain/services/api-key-secrets"
import { FileLinksOff } from "../../domain/services/file-links"
import { PrintStartsInMemory } from "../../domain/services/print-starts"
import { PrinterCommandsInMemory } from "../../domain/services/printer-commands"
import { PrinterControlOff } from "../../domain/services/printer-control"
import { PrinterErrorTextsNone } from "../../domain/services/printer-error-texts"
import { PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { PresetBundlesLive, StudioJobsInMemory } from "../../domain/services/studio-jobs"
import { TrayReadingsLive } from "../../domain/services/tray-readings"
import { TestLive } from "../../infrastructure/db/test-database"
import { apiKeyAuthLive } from "../http/api-key-auth"
import { McpServerHttpLive } from "./server"

const secret = "spk_moss_test"

const unused = () => Effect.die("not used")

const KeysLive = Layer.succeed(ApiKeyRepository, {
	findAll: () =>
		Effect.succeed([
			new ApiKey({
				id: ApiKeyId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
				name: ApiKeyName.make("moss"),
				keyHash: hashApiKey(Redacted.make(secret)),
				revokedAt: Option.none(),
				lastUsedAt: Option.none(),
				createdAt: new Date(0),
				updatedAt: new Date(0),
			}),
		]),
	markUsed: () => Effect.void,
	issue: unused,
	revoke: unused,
})

// The real MCP endpoint, tools and key check, over the test database.
const Routes = Layer.mergeAll(McpServerHttpLive, apiKeyAuthLive("/no-frontend-here")).pipe(
	Layer.provide(KeysLive),
	Layer.provideMerge(PrinterMonitorLive),
	Layer.provideMerge(PrinterCommandsInMemory),
	Layer.provideMerge(StudioJobsInMemory),
	Layer.provideMerge(TrayReadingsLive),
	Layer.provideMerge(PresetBundlesLive),
	Layer.provideMerge(FailureLogLive),
	Layer.provideMerge(PrintStartsInMemory),
	Layer.provideMerge(PrinterControlOff),
	Layer.provideMerge(FileLinksOff),
	Layer.provideMerge(PrinterErrorTextsNone),
	Layer.provideMerge(TestLive),
	Layer.provide(BunHttpServer.layerHttpServices),
)

const server = Effect.acquireRelease(
	Effect.sync(() => HttpRouter.toWebHandler(Routes)),
	(handler) => Effect.promise(() => handler.dispose()),
).pipe(Effect.map((handler) => (request: Request) => handler.handler(request)))

const headers = (session: string) => ({
	authorization: `Bearer ${secret}`,
	"content-type": "application/json",
	accept: "application/json, text/event-stream",
	...(session === "" ? {} : { "mcp-session-id": session }),
})

const rpcOf =
	(fetch: (request: Request) => Promise<Response>, session: string) => (body: unknown) =>
		Effect.promise(async () => {
			const response = await fetch(
				new Request("http://localhost/mcp", {
					method: "POST",
					headers: headers(session),
					body: JSON.stringify(body),
				}),
			)

			return { response, text: await response.text() }
		})

export const connect = Effect.gen(function* () {
	const handler = yield* server
	const first = yield* rpcOf(
		handler,
		"",
	)({
		jsonrpc: "2.0",
		id: 1,
		method: "initialize",
		params: {
			protocolVersion: "2025-11-25",
			capabilities: {},
			clientInfo: { name: "test", version: "0.0.0" },
		},
	})
	const rpc = rpcOf(handler, first.response.headers.get("mcp-session-id") ?? "")
	let next = 2

	return (name: string, args: unknown) =>
		rpc({ jsonrpc: "2.0", id: next++, method: "tools/call", params: { name, arguments: args } })
})
