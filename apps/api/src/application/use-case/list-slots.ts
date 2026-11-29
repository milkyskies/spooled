import { Effect } from "effect"
import type { ListedPrinterSlot } from "../../domain/models/printer-slot"
import type { DbError } from "../../domain/repositories/db-error"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"

export const listSlots = (): Effect.Effect<
	ReadonlyArray<ListedPrinterSlot>,
	DbError,
	PrinterSlotRepository
> =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository

		return yield* slots.findAll()
	}).pipe(Effect.withSpan("listSlots"))
