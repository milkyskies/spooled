import { DateTime, Effect, type Option } from "effect"
import type { FittedReport } from "../../domain/models/fitted-report"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { Transactor } from "../../domain/repositories/transactor"
import {
	allNozzlePositions,
	applyBedReport,
	applyNozzleReport,
	bedPosition,
} from "../../domain/services/match-fitted"

const applyNozzles = (reports: FittedReport["nozzles"], now: Date) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const nozzles = yield* NozzleRepository
		const stored = allNozzlePositions(yield* fitted.findNozzles())
		const next = applyNozzleReport(stored, reports, yield* nozzles.findAll(), now)

		// The printer repeats its full report every few minutes, and a repeated one leaves both positions as they are.
		if (next.every((position, index) => position === stored[index])) return

		yield* fitted.saveNozzles(next)
	})

const applyBed = (reportedId: Option.Option<string>, now: Date) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const beds = yield* BedRepository
		const stored = bedPosition(yield* fitted.findBed())
		const next = applyBedReport(stored, reportedId, yield* beds.findAll(), now)

		if (next === stored) return

		yield* fitted.saveBed(next)
	})

// Brings what is stored as fitted up to date with what the printer says about its nozzles and its build plate.
export const applyFittedReport = (report: FittedReport) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(
			Effect.gen(function* () {
				const fitted = yield* FittedRepository
				const now = yield* DateTime.nowAsDate

				yield* fitted.lock()

				if (report.nozzles.length > 0) yield* applyNozzles(report.nozzles, now)

				if (report.bedId !== undefined) yield* applyBed(report.bedId, now)
			}),
		)
	}).pipe(Effect.withSpan("applyFittedReport"))
