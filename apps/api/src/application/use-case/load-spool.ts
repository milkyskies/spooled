import { Effect, Option, Schema } from "effect"
import { type PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"

export const LoadSpoolChanges = Schema.Struct({
	spoolId: Schema.OptionFromNullOr(
		SpoolId.annotate({
			description:
				"The id of the spool now in the slot, from the spool list. Pass null to empty it.",
		}),
	),
})

export const LoadSpoolInput = Schema.Struct({
	slot: SlotName.annotate({
		description:
			"Where the spool sits on the printer: ams1-1 is the first tray of the first AMS, and external is the spool holder outside any AMS.",
	}),
	...LoadSpoolChanges.fields,
})
export type LoadSpoolInput = typeof LoadSpoolInput.Type

// One physical spool sits in one place, so loading it also empties the slot it was recorded in before.
const moveSpool = (id: SpoolId) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const slots = yield* PrinterSlotRepository
		const found = yield* spools.findForUpdate(id)

		if (Option.isNone(found)) {
			return yield* new SpoolNotFound({ id })
		}

		yield* slots.unload(id)
	})

export const loadSpool = (
	input: LoadSpoolInput,
): Effect.Effect<
	PrinterSlot,
	DbError | SpoolNotFound,
	PrinterSlotRepository | SpoolRepository | Transactor
> =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository
		const transactor = yield* Transactor

		return yield* transactor.run(
			Effect.gen(function* () {
				if (Option.isSome(input.spoolId)) yield* moveSpool(input.spoolId.value)

				return yield* slots.put(input.slot, input.spoolId)
			}),
		)
	}).pipe(Effect.withSpan("loadSpool", { attributes: { "printer.slot": input.slot } }))
