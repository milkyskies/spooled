import { Effect, Option, Schema } from "effect"
import { SpoolId } from "../../domain/models/spool"
import type { SpoolChange } from "../../domain/models/spool-change"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { SpoolRepository } from "../../domain/repositories/spool-repository"

export const ListSpoolChangesInput = Schema.Struct({
	id: SpoolId,
})
export type ListSpoolChangesInput = typeof ListSpoolChangesInput.Type

export const listSpoolChanges = (
	input: ListSpoolChangesInput,
): Effect.Effect<ReadonlyArray<SpoolChange>, DbError | SpoolNotFound, SpoolRepository> =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const spool = yield* spools.findById(input.id)

		if (Option.isNone(spool)) {
			return yield* new SpoolNotFound({ id: input.id })
		}

		return yield* spools.findChanges(input.id)
	}).pipe(Effect.withSpan("listSpoolChanges", { attributes: { "spool.id": input.id } }))
