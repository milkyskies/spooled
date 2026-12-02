import { Effect, Option, Schema, Struct } from "effect"
import { type Spool, SpoolId, SpoolStatus } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { Grams } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { fullestWeight } from "../../domain/services/spool-charge"

export const AdjustSpoolChanges = Schema.Struct({
	remainingGrams: Schema.optionalKey(Grams).annotate({
		description: "Filament left on the spool in grams, without the weight of the empty reel.",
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

// A weight set here was measured, so no grams that earlier jobs held back may move it again.
const adjust = (input: AdjustSpoolInput) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const charges = yield* SpoolChargeRepository
		const updated = yield* spools.update(input.id, Struct.omit(input, ["id"]))

		if (Option.isNone(updated)) {
			return yield* new SpoolNotFound({ id: input.id })
		}

		const spool = updated.value

		if (input.remainingGrams !== undefined) {
			yield* charges.settle(spool.id, fullestWeight(spool))
		}

		return spool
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
