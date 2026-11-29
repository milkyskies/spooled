import { Effect, Option, type Redacted, Schema } from "effect"
import { ApiKeyId } from "../../domain/models/api-key"
import { DuplicateApiKeyName } from "../../domain/models/duplicate-api-key-name"
import { ApiKeyName } from "../../domain/models/values"
import { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { ApiKeyGenerator, hashApiKey } from "../../domain/services/api-key-secrets"
import { IdGenerator } from "../../domain/services/id-generator"

export const CreateApiKeyInput = Schema.Struct({
	name: ApiKeyName,
})
export type CreateApiKeyInput = typeof CreateApiKeyInput.Type

// The returned key is the only copy, because the database keeps its hash.
export const createApiKey = (
	input: CreateApiKeyInput,
): Effect.Effect<
	Redacted.Redacted<string>,
	DbError | DuplicateApiKeyName,
	ApiKeyRepository | ApiKeyGenerator | IdGenerator
> =>
	Effect.gen(function* () {
		const apiKeys = yield* ApiKeyRepository
		const generator = yield* ApiKeyGenerator
		const ids = yield* IdGenerator
		const id = ApiKeyId.make(yield* ids.nextId())
		const key = yield* generator.generate()

		const issued = yield* apiKeys.issue({ id, name: input.name, keyHash: hashApiKey(key) })

		if (Option.isNone(issued)) {
			return yield* new DuplicateApiKeyName({ name: input.name })
		}

		return key
	}).pipe(Effect.withSpan("createApiKey", { attributes: { "apiKey.name": input.name } }))
