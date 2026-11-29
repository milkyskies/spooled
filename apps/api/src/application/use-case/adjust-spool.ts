import { Effect, Option, Schema, Struct } from "effect"
import { type Spool, SpoolId, SpoolStatus } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { Grams } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { SpoolRepository } from "../../domain/repositories/spool-repository"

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

export const adjustSpool = (
	input: AdjustSpoolInput,
): Effect.Effect<Spool, DbError | SpoolNotFound, SpoolRepository> =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const updated = yield* spools.update(input.id, Struct.omit(input, ["id"]))

		if (Option.isNone(updated)) {
			return yield* new SpoolNotFound({ id: input.id })
		}

		return updated.value
	}).pipe(Effect.withSpan("adjustSpool", { attributes: { "spool.id": input.id } }))
