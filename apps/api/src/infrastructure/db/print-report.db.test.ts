import { describe, expect, layer } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { listQueue } from "../../application/use-case/list-queue"
import { ClockTime } from "../../domain/models/alert-settings"
import { PrintReport } from "../../domain/models/print-report"
import { PrintReportRepository } from "../../domain/repositories/print-report-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addPlate = decoded(CreatePlateInput, createPlate)
const addRun = decoded(AddQueueEntryInput, addQueueEntry)

const reportAt = (reportedAt: Date, remainingMinutes: number) =>
	new PrintReport({
		state: "printing",
		plate: Option.some("test-cube"),
		startedAt: Option.some(new Date(reportedAt.getTime() - 130 * 60_000)),
		remainingMinutes: Option.some(remainingMinutes),
		progressPercent: Option.some(72),
		reportedAt,
	})

describe.skipIf(Option.isNone(testDatabaseUrl))("the stored print report, against Postgres", () => {
	// A fresh monitor reads offline with nothing kept, as it does right after a restart.
	layer(Layer.merge(TestLive, PrinterMonitorLive), {
		excludeTestServices: true,
		concurrent: false,
	})((it) => {
		it.effect("keeps one report, replaces it and clears it", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				const reports = yield* PrintReportRepository
				const first = reportAt(new Date("2026-12-03T14:30:00Z"), 50)
				const second = reportAt(new Date("2026-12-03T14:31:00Z"), 49)

				expect(yield* reports.find()).toStrictEqual(Option.none())

				yield* reports.save(first)
				yield* reports.save(second)

				expect(yield* reports.find()).toStrictEqual(Option.some(second))

				yield* reports.clear()

				expect(yield* reports.find()).toStrictEqual(Option.none())
			}),
		)

		it.effect(
			"plans the queue after a restart from the stored report of the print on the printer",
			() =>
				Effect.gen(function* () {
					yield* emptyDatabase

					// Hours that never close and no plate gap, so the next run starts the moment the print ends, whatever the time of the test.
					yield* (yield* SettingRepository).save({
						hoursStart: ClockTime.make("00:00"),
						hoursEnd: ClockTime.make("00:00"),
						plateGapMinutes: 0,
					})

					const reportedAt = new Date()

					yield* (yield* PrintReportRepository).save(reportAt(reportedAt, 50))
					yield* addDesign({ slug: "bell-lever", name: "Bell lever" })
					const plate = yield* addPlate({ designSlug: "bell-lever", name: "lever", outputs: [] })

					yield* addRun({ plateId: plate.id, minutes: 60, purpose: "personal", printAnyway: true })

					const [queued] = yield* listQueue()
					const ends = reportedAt.getTime() + 50 * 60_000

					expect(queued?.fromLastReport).toBe(true)
					expect(queued?.estimatedStartAt.getTime()).toBe(ends)
					expect(queued?.estimatedFinishAt.getTime()).toBe(ends + 60 * 60_000)
				}),
		)
	})
})
