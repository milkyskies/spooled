import { DateTime, Effect, Schema } from "effect"
import { ListedPlatform } from "../../domain/models/platform"
import type { DbError } from "../../domain/repositories/db-error"
import { PlatformRepository } from "../../domain/repositories/platform-repository"
import { PlatformRuleRepository } from "../../domain/repositories/platform-rule-repository"
import { rulesOf } from "../../domain/services/describe-listing"
import { japanDate } from "../../domain/services/japan-date"
import { feeRuleOn } from "../../domain/services/platform-fee"

export const ListPlatformsInput = Schema.Struct({})
export type ListPlatformsInput = typeof ListPlatformsInput.Type

export const listPlatforms = (
	_input: ListPlatformsInput,
): Effect.Effect<
	ReadonlyArray<ListedPlatform>,
	DbError,
	PlatformRepository | PlatformRuleRepository
> =>
	Effect.gen(function* () {
		const platforms = yield* PlatformRepository
		const platformRules = yield* PlatformRuleRepository
		const found = yield* platforms.findAll()
		const fees = yield* platforms.findFees()
		const rules = yield* platformRules.findAll()
		const today = japanDate(DateTime.toDateUtc(yield* DateTime.now))

		return found.map(
			(platform) =>
				new ListedPlatform({
					...platform,
					currentFee: feeRuleOn(
						fees.filter((fee) => fee.platformId === platform.id),
						today,
					),
					rules: rulesOf(platform.id, rules),
				}),
		)
	}).pipe(Effect.withSpan("listPlatforms"))
