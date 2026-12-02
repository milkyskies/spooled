import { DateTime, Effect, Match, Option, Schema } from "effect"
import { type Spool, SpoolId, SpoolStatus } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { Grams, NonBlankText } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { fullestWeight } from "../../domain/services/spool-charge"

export const AdjustSpoolChanges = Schema.Struct({
	remainingGrams: Schema.optionalKey(Grams).annotate({
		description: "Filament left on the spool in grams, without the weight of the empty reel.",
	}),
	weighed: Schema.optionalKey(Schema.Boolean).annotate({
		description:
			"True when remainingGrams was read from a scale, so the spool's list shows a weighing. Omit or false for a number set without a scale.",
	}),
	reason: Schema.optionalKey(NonBlankText).annotate({
		description: "Why the grams changed, shown in the spool's list.",
	}),
	status: Schema.optionalKey(SpoolStatus),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
})

export const AdjustSpoolInput = Schema.Struct({
	id: SpoolId,
	...AdjustSpoolChanges.fields,
})
export type AdjustSpoolInput = typeof AdjustSpoolInput.Type

const setGrams = (spool: Spool, input: AdjustSpoolInput, remainingGrams: Grams) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const charges = yield* SpoolChargeRepository
		const actor = yield* CurrentActor
		const kind = Match.value(input.weighed === true).pipe(
			Match.when(true, () => "weighed" as const),
			Match.when(false, () => "adjusted" as const),
			Match.exhaustive,
		)
		const changed = yield* spools.changeGrams(spool.id, {
			kind,
			toGrams: remainingGrams,
			at: DateTime.toDateUtc(yield* DateTime.now),
			actor: actor.name,
			reason: Option.fromUndefinedOr(input.reason),
			printJobId: Option.none(),
		})
		const weighed = Option.getOrElse(changed, () => spool)

		yield* charges.settle(weighed.id, fullestWeight(weighed))

		return weighed
	})

// A weight set here was measured, so no grams that earlier jobs held back may move it again.
const adjust = (input: AdjustSpoolInput) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const updated = yield* spools.update(input.id, {
			...(input.status === undefined ? {} : { status: input.status }),
			...(input.notes === undefined ? {} : { notes: input.notes }),
		})

		if (Option.isNone(updated)) {
			return yield* new SpoolNotFound({ id: input.id })
		}

		if (input.remainingGrams === undefined) return updated.value

		return yield* setGrams(updated.value, input, input.remainingGrams)
	})

// The update locks the spool's row until the transaction ends, so a correction of the same spool waits for the charges to be settled.
export const adjustSpool = (
	input: AdjustSpoolInput,
): Effect.Effect<
	Spool,
	DbError | SpoolNotFound,
	SpoolChargeRepository | SpoolRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(adjust(input))
	}).pipe(Effect.withSpan("adjustSpool", { attributes: { "spool.id": input.id } }))
