import { Effect, Option, Schema } from "effect"
import { ApiKeyNotFound } from "../../domain/models/api-key-not-found"
import { ApiKeyName } from "../../domain/models/values"
import { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import type { DbError } from "../../domain/repositories/db-error"

export const RevokeApiKeyInput = Schema.Struct({
	name: ApiKeyName,
})
export type RevokeApiKeyInput = typeof RevokeApiKeyInput.Type

export const revokeApiKey = (
	input: RevokeApiKeyInput,
): Effect.Effect<void, DbError | ApiKeyNotFound, ApiKeyRepository> =>
	Effect.gen(function* () {
		const apiKeys = yield* ApiKeyRepository
		const revoked = yield* apiKeys.revoke(input.name)

		if (Option.isNone(revoked)) {
			return yield* new ApiKeyNotFound({ name: input.name })
		}
	}).pipe(Effect.withSpan("revokeApiKey", { attributes: { "apiKey.name": input.name } }))
