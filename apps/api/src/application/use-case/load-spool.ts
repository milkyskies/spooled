import { Effect, Option, Schema } from "effect"
import type { FilamentId } from "../../domain/models/filament"
import { type PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { TrayProfileId } from "../../domain/models/tray-profile"
import type { DbError } from "../../domain/repositories/db-error"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { TrayProfileRepository } from "../../domain/repositories/tray-profile-repository"
import { reportedValues } from "../../domain/services/compare-trays"
import { IdGenerator } from "../../domain/services/id-generator"
import { trayProfileKey } from "../../domain/services/tray-profile-key"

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
			"Where the spool sits on the printer: ams1-1 is the first tray of the first AMS, amsht1-1 is the first AMS HT, external is the spool holder outside any AMS, and external2 is the second holder on a printer with two nozzles.",
	}),
	...LoadSpoolChanges.fields,
})
export type LoadSpoolInput = typeof LoadSpoolInput.Type

// Remembers the answer, so the next tray reporting the same values needs no question.
const learnTray = (slot: PrinterSlot, filamentId: FilamentId) =>
	Effect.gen(function* () {
		const profiles = yield* TrayProfileRepository
		const ids = yield* IdGenerator
		const key = trayProfileKey(reportedValues(slot))

		if (Option.isNone(key)) return

		const id = TrayProfileId.make(yield* ids.nextId())

		yield* profiles.save({ id, filamentId, ...key.value })
	})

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

		return found.value
	})

// Records the spool as the slot's manual choice without learning the tray, for a slot spooled is about to set on the printer: the values the tray reports now belong to the spool that was there before.
export const recordSpoolChoice = (slot: SlotName, spoolId: SpoolId) =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository
		const transactor = yield* Transactor

		return yield* transactor.run(
			moveSpool(spoolId).pipe(Effect.andThen(slots.put(slot, Option.some(spoolId)))),
		)
	})

export const loadSpool = (
	input: LoadSpoolInput,
): Effect.Effect<
	PrinterSlot,
	DbError | SpoolNotFound,
	IdGenerator | PrinterSlotRepository | SpoolRepository | Transactor | TrayProfileRepository
> =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository
		const transactor = yield* Transactor

		return yield* transactor.run(
			Effect.gen(function* () {
				const spool = yield* Effect.transposeOption(Option.map(input.spoolId, moveSpool))
				const slot = yield* slots.put(input.slot, input.spoolId)

				if (Option.isSome(spool)) yield* learnTray(slot, spool.value.filamentId)

				return slot
			}),
		)
	}).pipe(Effect.withSpan("loadSpool", { attributes: { "printer.slot": input.slot } }))
