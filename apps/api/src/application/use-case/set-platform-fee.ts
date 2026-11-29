import { Effect, Option, Schema } from "effect"
import {
	BasisPoints,
	FeeAppliesTo,
	type PlatformFee,
	PlatformFeeId,
	PlatformKey,
} from "../../domain/models/platform"
import { CalendarDate, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { PlatformRepository } from "../../domain/repositories/platform-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { getPlatformByKey } from "./get-platform-by-key"

export const SetPlatformFeeDetails = Schema.Struct({
	startsOn: CalendarDate.annotate({
		description: "The first order date the rule applies to, as YYYY-MM-DD in Japan.",
	}),
	percentBasisPoints: BasisPoints.annotate({
		description: "The percentage fee in hundredths of a percent, so 1067 means 10.67%.",
	}),
	fixedYen: Schema.OptionFromOptionalNullOr(
		Yen.annotate({ description: "A fixed fee per order in yen, added to the percentage." }),
	),
	appliesTo: FeeAppliesTo.annotate({
		description: "Whether the percentage is charged on the items alone or on items and shipping.",
	}),
})

export const SetPlatformFeeInput = Schema.Struct({
	platform: PlatformKey,
	...SetPlatformFeeDetails.fields,
})
export type SetPlatformFeeInput = typeof SetPlatformFeeInput.Type

export const setPlatformFee = (
	input: SetPlatformFeeInput,
): Effect.Effect<PlatformFee, DbError, PlatformRepository | IdGenerator> =>
	Effect.gen(function* () {
		const platform = yield* getPlatformByKey(input.platform)
		const platforms = yield* PlatformRepository
		const ids = yield* IdGenerator
		const id = PlatformFeeId.make(yield* ids.nextId())

		return yield* platforms.upsertFee({
			id,
			platformId: platform.id,
			startsOn: input.startsOn,
			percentBasisPoints: input.percentBasisPoints,
			fixedYen: Option.getOrElse(input.fixedYen, () => Yen.make(0)),
			appliesTo: input.appliesTo,
		})
	}).pipe(Effect.withSpan("setPlatformFee", { attributes: { "platform.key": input.platform } }))
