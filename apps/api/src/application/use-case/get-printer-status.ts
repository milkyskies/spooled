import { Effect, Option } from "effect"
import { LivePrinterStatus, type PrinterReading } from "../../domain/models/live-printer-status"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { describeFaults } from "./describe-faults"
import { readQueue } from "./read-queue"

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

export const getPrinterStatus = (): Effect.Effect<
	LivePrinterStatus,
	DbError,
	PrinterMonitor | PrinterErrorTexts | QueueRepository | OrderRepository
> =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor
		const reading = yield* monitor.latest
		const queueEntryId = yield* printingEntry(reading)

		const faults = yield* describeFaults(reading.faults)

		return new LivePrinterStatus({ ...reading, faults, queueEntryId })
	}).pipe(Effect.withSpan("getPrinterStatus"))
