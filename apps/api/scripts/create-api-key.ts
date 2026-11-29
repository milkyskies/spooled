import { BunRuntime } from "@effect/platform-bun"
import { Console, Effect, Layer, Redacted, Schema } from "effect"
import { CreateApiKeyInput, createApiKey } from "../src/application/use-case/create-api-key"
import { ApiKeyGeneratorLive } from "../src/domain/services/api-key-secrets"
import { IdGeneratorLive } from "../src/domain/services/id-generator"
import { ApiKeyRepositoryLive } from "../src/infrastructure/db/api-key-repository"
import { SqlLive } from "../src/infrastructure/db/sql-live"

const ScriptLive = Layer.mergeAll(ApiKeyRepositoryLive, ApiKeyGeneratorLive, IdGeneratorLive).pipe(
	Layer.provide(SqlLive),
)

const program = Effect.gen(function* () {
	const input = yield* Schema.decodeUnknownEffect(CreateApiKeyInput)({ name: Bun.argv[2] })
	const key = yield* createApiKey(input)

	yield* Console.error(`API key for ${input.name}. It is shown only once:`)
	yield* Console.log(Redacted.value(key))
}).pipe(Effect.provide(ScriptLive))

BunRuntime.runMain(program)
