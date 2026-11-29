import { BunRuntime } from "@effect/platform-bun"
import { Effect, Layer, Schema } from "effect"
import { RevokeApiKeyInput, revokeApiKey } from "../src/application/use-case/revoke-api-key"
import { ApiKeyRepositoryLive } from "../src/infrastructure/db/api-key-repository"
import { SqlLive } from "../src/infrastructure/db/sql-live"

const ScriptLive = ApiKeyRepositoryLive.pipe(Layer.provide(SqlLive))

const program = Effect.gen(function* () {
	const input = yield* Schema.decodeUnknownEffect(RevokeApiKeyInput)({ name: Bun.argv[2] })

	yield* revokeApiKey(input)
	yield* Effect.logInfo(`revoked the API key for ${input.name}`)
}).pipe(Effect.provide(ScriptLive))

BunRuntime.runMain(program)
