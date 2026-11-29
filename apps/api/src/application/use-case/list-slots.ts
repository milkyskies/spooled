import { Effect, Option } from "effect"
import { ListedPrinterSlot } from "../../domain/models/printer-slot"
import type { DbError } from "../../domain/repositories/db-error"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"

export const listSlots = (): Effect.Effect<
	ReadonlyArray<ListedPrinterSlot>,
	DbError,
	PrinterSlotRepository
> =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository

		const stored = yield* slots.findAll()
		const held = new Set(stored.flatMap((slot) => Option.toArray(slot.spoolId)))

		// A candidate loaded elsewhere since the question was asked cannot be the answer while it stays there.
		return stored.map(
			(slot) =>
				new ListedPrinterSlot({
					...slot,
					candidateSpoolIds: slot.candidateSpoolIds.filter((id) => !held.has(id)),
				}),
		)
	}).pipe(Effect.withSpan("listSlots"))
