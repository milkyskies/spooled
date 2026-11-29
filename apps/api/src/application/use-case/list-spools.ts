import { Effect, Schema } from "effect"
import type { FilamentNotFound } from "../../domain/models/filament-not-found"
import { type ListedSpool, SpoolStatus } from "../../domain/models/spool"
import { FilamentKey } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { getFilamentByKey } from "./get-filament-by-key"

export const ListSpoolsInput = Schema.Struct({
	status: Schema.optionalKey(SpoolStatus),
	filamentKey: Schema.optionalKey(FilamentKey),
})
export type ListSpoolsInput = typeof ListSpoolsInput.Type

export const listSpools = (
	input: ListSpoolsInput,
): Effect.Effect<
	ReadonlyArray<ListedSpool>,
	DbError | FilamentNotFound,
	FilamentRepository | SpoolRepository
> =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const { filamentKey, ...filter } = input

		if (filamentKey === undefined) return yield* spools.findAll(filter)

		const filament = yield* getFilamentByKey(filamentKey)

		return yield* spools.findAll({ ...filter, filamentId: filament.id })
	}).pipe(Effect.withSpan("listSpools"))
