import { Array as Arr, DateTime, Effect, Option } from "effect"
import { OutsidePrint, QueueDay } from "../../domain/models/queue-day"
import type { QueuedEntry } from "../../domain/models/queue-entry"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { PrintReportRepository } from "../../domain/repositories/print-report-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { checkEntries } from "../../domain/services/check-queue-entry"
import { currentSetup, fittedSetups } from "../../domain/services/current-setup"
import { filamentWarnings } from "../../domain/services/filament-warnings"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { estimateQueue } from "../../domain/services/queue-order"
import { runOnPrinter } from "../../domain/services/run-on-printer"
import { modelChangedSinceSlice, runVersion } from "../../domain/services/run-version"
import { getSettings } from "./get-settings"
import { readQueue } from "./read-queue"
import { readReadinessBooks } from "./read-readiness-books"
import type { ReadinessServices } from "./readiness-services"

type QueueDayServices =
	| QueueRepository
	| OrderRepository
	| PlateRepository
	| PlateVersionRepository
	| ReadinessServices
	| PrinterMonitor
	| RunningPrintRepository
	| PrintReportRepository
	| SettingRepository

export const getQueueDay = (): Effect.Effect<QueueDay, DbError, QueueDayServices> =>
	Effect.gen(function* () {
		const plateRepository = yield* PlateRepository
		const entries = yield* readQueue
		const books = yield* readReadinessBooks
		const plates = yield* plateRepository.findAll({})
		const byId = new Map(plates.map((plate) => [plate.id, plate]))
		const versions = yield* (yield* PlateVersionRepository).findByPlates(
			Arr.dedupe(Arr.getSomes(entries.map((entry) => entry.plateId))),
		)
		const setups = fittedSetups(books.fitted)
		const monitor = yield* PrinterMonitor
		const reading = yield* monitor.latest
		const lastPrint = yield* (yield* PrintReportRepository).find()
		const running = Arr.findLast(yield* (yield* RunningPrintRepository).findAll(), (print) =>
			Option.isNone(print.ended),
		)
		const paid = yield* (yield* OrderRepository).findAll({ status: "paid" })
		const settings = yield* getSettings({})
		const now = yield* DateTime.nowAsDate

		const onPrinter = runOnPrinter({ reading, lastPrint, entries, running, now })
		const plan = estimateQueue({
			entries: checkEntries(entries, plates, books),
			now,
			onPrinter,
			setup: currentSetup(books.fitted),
			warningsFor: (entry) =>
				Option.match(
					Option.flatMap(entry.plateId, (id) => Option.fromUndefinedOr(byId.get(id))),
					{
						onNone: () => [],
						onSome: (plate) => filamentWarnings(plate, books.filaments, setups),
					},
				),
			versionOf: (entry) => {
				const version = Option.flatMap(entry.plateId, (plateId) =>
					runVersion(
						versions.filter((each) => each.plateId === plateId),
						entry.pinnedVersionId,
					),
				)
				const slice = Option.flatMap(
					Option.flatMap(entry.plateId, (id) => Option.fromUndefinedOr(byId.get(id))),
					(plate) => plate.slice,
				)

				return { version, modelChanged: modelChangedSinceSlice(slice, version) }
			},
			settings: {
				hours: { start: settings.hoursStart, end: settings.hoursEnd },
				gapMinutes: settings.plateGapMinutes,
			},
			orderNumbers: new Map(paid.map((order) => [order.id, order.platformOrderId])),
		})

		return new QueueDay({
			entries: plan.entries,
			idle: plan.idle,
			outsidePrint: Option.flatMap(onPrinter, (print) =>
				Option.isSome(print.entryId)
					? Option.none()
					: Option.some(
							new OutsidePrint({
								plate: Option.orElse(reading.plate, () =>
									Option.flatMap(lastPrint, (report) => report.plate),
								),
								startedAt: print.startedAt,
								endsAt: print.endsAt,
								paused: reading.state === "paused",
							}),
						),
			),
			hoursStart: settings.hoursStart,
			hoursEnd: settings.hoursEnd,
			plateGapMinutes: settings.plateGapMinutes,
		})
	}).pipe(Effect.withSpan("getQueueDay"))

export const listQueue = (): Effect.Effect<ReadonlyArray<QueuedEntry>, DbError, QueueDayServices> =>
	Effect.map(getQueueDay(), (day) => day.entries)
