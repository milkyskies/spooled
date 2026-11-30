import { and, asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { type PlatformId, PlatformRuleRecord } from "../../domain/models/platform"
import type { ShopRule, ShopRuleKey } from "../../domain/models/platform-rules"
import { PlatformRuleRepository } from "../../domain/repositories/platform-rule-repository"
import { rowReaders, wrapDbError } from "./query"
import { platformRuleTable } from "./schema"

const rules = rowReaders(PlatformRuleRecord)

export const PlatformRuleRepositoryLive = Layer.effect(
	PlatformRuleRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () =>
			rules.many(
				db
					.select({
						platformId: platformRuleTable.platformId,
						rule: platformRuleTable.rule,
						limit: platformRuleTable.maximum,
						source: platformRuleTable.source,
					})
					.from(platformRuleTable)
					.orderBy(asc(platformRuleTable.platformId), asc(platformRuleTable.rule)),
			)

		const remove = (platformId: PlatformId, rule: ShopRuleKey) =>
			wrapDbError(
				db
					.delete(platformRuleTable)
					.where(
						and(eq(platformRuleTable.platformId, platformId), eq(platformRuleTable.rule, rule)),
					)
					.pipe(Effect.asVoid),
			)

		const upsert = (platformId: PlatformId, rule: ShopRuleKey, value: ShopRule) => {
			const stored = { maximum: value.limit, source: value.source }

			return wrapDbError(
				db
					.insert(platformRuleTable)
					.values({ platformId, rule, ...stored })
					.onConflictDoUpdate({
						target: [platformRuleTable.platformId, platformRuleTable.rule],
						set: { ...stored, updatedAt: sql`now()` },
					})
					.pipe(Effect.asVoid),
			)
		}

		const set = (platformId: PlatformId, rule: ShopRuleKey, value: Option.Option<ShopRule>) =>
			Option.match(value, {
				onNone: () => remove(platformId, rule),
				onSome: (found) => upsert(platformId, rule, found),
			})

		return PlatformRuleRepository.of({ findAll, set })
	}),
)
