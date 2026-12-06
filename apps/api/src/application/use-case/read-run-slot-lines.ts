import { Effect, Option } from "effect"
import type { RunRecord } from "../../domain/models/running-print"
import type { SlotLine } from "../../domain/models/slot-line"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { slotLinesOfRun } from "../../domain/services/slot-lines"

// A run whose plate spooled never read has nothing to check.
export const readRunSlotLines = (run: RunRecord) =>
	Effect.gen(function* () {
		if (Option.isNone(run.plate)) return [] satisfies ReadonlyArray<SlotLine>

		const slots = yield* (yield* PrinterSlotRepository).findAll()
		const spools = yield* (yield* SpoolRepository).findAll({})
		const filaments = yield* (yield* FilamentRepository).findAll()
		const file = yield* (yield* RunFileRepository).find(run.firstSeenAt)

		return slotLinesOfRun(
			run.plate.value,
			run.trayMapping,
			{
				slots,
				spools,
				filaments: new Map(filaments.map((filament) => [filament.key, filament])),
			},
			{
				startLink: run.startLink,
				file,
				fetchable: Option.exists(run.fileUrl, (url) => url.startsWith("https:")),
			},
		)
	}).pipe(Effect.withSpan("readRunSlotLines"))
