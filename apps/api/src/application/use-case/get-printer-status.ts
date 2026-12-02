import { Effect, Option } from "effect"
import { LivePrinterStatus, type PrinterReading } from "../../domain/models/live-printer-status"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { describeFaults } from "./describe-faults"
import { readQueue } from "./read-queue"
import { readRunSlotLines } from "./read-run-slot-lines"

const printingEntry = ({ state, plate }: PrinterReading) =>
	Effect.gen(function* () {
		const isOnThePrinter = state === "printing" || state === "paused"

		if (!isOnThePrinter || Option.isNone(plate)) return Option.none()

		const entry = (yield* readQueue).find(
			(queued) =>
				queued.status === "printing" && Option.exists(queued.plateName, (n) => n === plate.value),
		)

		return Option.fromNullishOr(entry?.id)
	})

// The slots are read as they are now, so a spool swapped during the print changes the lines.
const slotLinesOfPrinting = ({ state }: PrinterReading) =>
	Effect.gen(function* () {
		if (state !== "printing" && state !== "paused") return []

		const open = (yield* (yield* RunningPrintRepository).findAll()).filter((print) =>
			Option.isNone(print.ended),
		)
		const current = open.at(-1)

		return current === undefined ? [] : yield* readRunSlotLines(current.run)
	})

export const getPrinterStatus = (): Effect.Effect<
	LivePrinterStatus,
	DbError,
	| PrinterMonitor
	| QueueRepository
	| OrderRepository
	| RunningPrintRepository
	| PrinterSlotRepository
	| SpoolRepository
	| FilamentRepository
	| PrinterErrorTexts
> =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor
		const reading = yield* monitor.latest
		const queueEntryId = yield* printingEntry(reading)

		const slotLines = yield* slotLinesOfPrinting(reading)
		const faults = yield* describeFaults(reading.faults)

		return new LivePrinterStatus({ ...reading, faults, queueEntryId, slotLines })
	}).pipe(Effect.withSpan("getPrinterStatus"))
