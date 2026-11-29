import { and, eq, isNotNull, isNull, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer } from "effect"
import { ApiKey, type ApiKeyId } from "../../domain/models/api-key"
import type { ApiKeyName } from "../../domain/models/values"
import { ApiKeyRepository, type NewApiKey } from "../../domain/repositories/api-key-repository"
import { rowReaders, wrapDbError } from "./query"
import { apiKeyTable } from "./schema"

const apiKeys = rowReaders(ApiKey)

export const ApiKeyRepositoryLive = Layer.effect(
	ApiKeyRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () => apiKeys.many(db.select().from(apiKeyTable))

		const issue = (key: NewApiKey) =>
			apiKeys.first(
				db
					.insert(apiKeyTable)
					.values(key)
					.onConflictDoUpdate({
						target: apiKeyTable.name,
						set: { keyHash: key.keyHash, revokedAt: null, lastUsedAt: null, updatedAt: sql`now()` },
						setWhere: isNotNull(apiKeyTable.revokedAt),
					})
					.returning(),
			)

		const revoke = (name: ApiKeyName) =>
			apiKeys.first(
				db
					.update(apiKeyTable)
					.set({ revokedAt: sql`now()`, updatedAt: sql`now()` })
					.where(and(eq(apiKeyTable.name, name), isNull(apiKeyTable.revokedAt)))
					.returning(),
			)

		const markUsed = (id: ApiKeyId) =>
			wrapDbError(
				db.update(apiKeyTable).set({ lastUsedAt: sql`now()` }).where(eq(apiKeyTable.id, id)),
			).pipe(Effect.asVoid)

		return ApiKeyRepository.of({ findAll, issue, revoke, markUsed })
	}),
)
