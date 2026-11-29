import { Array as Arr, Effect, Option, type Redacted } from "effect"
import type { ApiKey } from "../../domain/models/api-key"
import { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { hashApiKey, isSameHash } from "../../domain/services/api-key-secrets"

// None covers an unknown and a revoked key alike, so a caller cannot tell them apart.
export const authenticateApiKey = (
	key: Redacted.Redacted<string>,
): Effect.Effect<Option.Option<ApiKey>, DbError, ApiKeyRepository> =>
	Effect.gen(function* () {
		const apiKeys = yield* ApiKeyRepository
		const presented = hashApiKey(key)
		const stored = yield* apiKeys.findAll()

		// Every stored hash is compared here, because a database lookup by hash would not run in constant time.
		const found = Arr.head(stored.filter((apiKey) => isSameHash(apiKey.keyHash, presented))).pipe(
			Option.filter((apiKey) => Option.isNone(apiKey.revokedAt)),
		)

		if (Option.isSome(found)) {
			yield* apiKeys.markUsed(found.value.id)
		}

		return found
	}).pipe(Effect.withSpan("authenticateApiKey"))
