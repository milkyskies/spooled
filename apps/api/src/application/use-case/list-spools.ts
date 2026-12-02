import { Effect, Schema } from "effect"
import type { FilamentNotFound } from "../../domain/models/filament-not-found"
import { type ListedSpool, SpoolStatus } from "../../domain/models/spool"
import { FilamentKey } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { searchWords, spoolMatches } from "../../domain/services/spool-search"
import { getFilamentByKey } from "./get-filament-by-key"

export const ListSpoolsInput = Schema.Struct({
	status: Schema.optionalKey(SpoolStatus),
	filamentKey: Schema.optionalKey(FilamentKey),
	search: Schema.optionalKey(
		Schema.String.annotate({
			description:
				"Words to find, such as white or elegoo petg. A spool matches when every word is in its filament name, key, brand, material, colour word, shop, notes or the name of its slot, such as slot 2. Case, full-width letters and hiragana against katakana make no difference. Words past the tenth are ignored.",
		}),
	),
})
export type ListSpoolsInput = typeof ListSpoolsInput.Type

export const listSpools = (
	input: ListSpoolsInput,
): Effect.Effect<
	ReadonlyArray<ListedSpool>,
	DbError | FilamentNotFound,
	FilamentRepository | PrinterSlotRepository | SpoolRepository
> =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const { filamentKey, search, ...filter } = input
		const found =
			filamentKey === undefined
				? yield* spools.findAll(filter)
				: yield* spools.findAll({
						...filter,
						filamentId: (yield* getFilamentByKey(filamentKey)).id,
					})
		const words = searchWords(search ?? "")

		if (words.length === 0) return found

		const filaments = yield* (yield* FilamentRepository).findAll()
		const slots = yield* (yield* PrinterSlotRepository).findAll()
		const filamentsByKey = new Map(filaments.map((filament) => [filament.key, filament]))

		return found.filter((spool) =>
			spoolMatches(
				words,
				spool,
				filamentsByKey.get(spool.filamentKey),
				slots
					.filter(({ spoolId }) => spoolId._tag === "Some" && spoolId.value === spool.id)
					.map(({ slot }) => slot),
			),
		)
	}).pipe(Effect.withSpan("listSpools"))
