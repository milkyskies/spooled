import { Effect, Schema } from "effect"
import { type ListedPlatform, PlatformKey } from "../../domain/models/platform"
import { PlatformRules, ShopRuleKey } from "../../domain/models/platform-rules"
import { DbError } from "../../domain/repositories/db-error"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import { PlatformRuleRepository } from "../../domain/repositories/platform-rule-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { getPlatformByKey } from "./get-platform-by-key"
import { listPlatforms } from "./list-platforms"

export const SetPlatformRulesChanges = Schema.Struct({
	titleMax: Schema.optionalKey(PlatformRules.fields.titleMax),
	titleShownFirst: Schema.optionalKey(PlatformRules.fields.titleShownFirst),
	tagMax: Schema.optionalKey(PlatformRules.fields.tagMax),
	descriptionMax: Schema.optionalKey(PlatformRules.fields.descriptionMax),
	imageMax: Schema.optionalKey(PlatformRules.fields.imageMax),
})

export const SetPlatformRulesInput = Schema.Struct({
	platform: PlatformKey,
	...SetPlatformRulesChanges.fields,
})
export type SetPlatformRulesInput = typeof SetPlatformRulesInput.Type

export const setPlatformRules = (
	input: SetPlatformRulesInput,
): Effect.Effect<
	ListedPlatform,
	DbError,
	PlatformRepository | PlatformRuleRepository | Transactor
> =>
	Effect.gen(function* () {
		const rules = yield* PlatformRuleRepository
		const transactor = yield* Transactor
		const platform = yield* getPlatformByKey(input.platform)
		const store = Effect.forEach(
			ShopRuleKey.literals,
			(rule) => {
				const value = input[rule]

				return value === undefined ? Effect.void : rules.set(platform.id, rule, value)
			},
			{ discard: true },
		)

		yield* transactor.run(store)

		const listed = (yield* listPlatforms({})).find((found) => found.id === platform.id)

		if (listed === undefined) {
			return yield* new DbError({ cause: "the platform could not be read back" })
		}

		return listed
	}).pipe(Effect.withSpan("setPlatformRules", { attributes: { "platform.key": input.platform } }))
