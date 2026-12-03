import { Array as Arr, DateTime, Effect, Option } from "effect"
import type { QueuedEntry } from "../../domain/models/queue-entry"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintReportRepository } from "../../domain/repositories/print-report-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { checkEntries } from "../../domain/services/check-queue-entry"
import { currentSetup, fittedSetups } from "../../domain/services/current-setup"
import { filamentWarnings } from "../../domain/services/filament-warnings"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { estimateQueue } from "../../domain/services/queue-order"
import { runOnPrinter } from "../../domain/services/run-on-printer"
import { readQueue } from "./read-queue"
import { readReadinessBooks } from "./read-readiness-books"
import type { ReadinessServices } from "./readiness-services"

export const listQueue = (): Effect.Effect<
	ReadonlyArray<QueuedEntry>,
	DbError,
	| QueueRepository
	| OrderRepository
	| PlateRepository
	| ReadinessServices
	| PrinterMonitor
	| RunningPrintRepository
	| PrintReportRepository
> =>
	Effect.gen(function* () {
		const plateRepository = yield* PlateRepository
		const entries = yield* readQueue
		const books = yield* readReadinessBooks
		const plates = yield* plateRepository.findAll({})
		const byId = new Map(plates.map((plate) => [plate.id, plate]))
		const setups = fittedSetups(books.fitted)
		const monitor = yield* PrinterMonitor
		const reading = yield* monitor.latest
		const lastPrint = yield* (yield* PrintReportRepository).find()
		const running = Arr.findLast(yield* (yield* RunningPrintRepository).findAll(), (print) =>
			Option.isNone(print.ended),
		)
		const now = yield* DateTime.nowAsDate

		return estimateQueue(
			checkEntries(entries, plates, books),
			now,
			runOnPrinter({ reading, lastPrint, entries, running, now }),
			currentSetup(books.fitted),
			(entry) =>
				Option.match(
					Option.flatMap(entry.plateId, (id) => Option.fromUndefinedOr(byId.get(id))),
					{
						onNone: () => [],
						onSome: (plate) => filamentWarnings(plate, books.filaments, setups),
					},
				),
		)
	}).pipe(Effect.withSpan("listQueue"))
