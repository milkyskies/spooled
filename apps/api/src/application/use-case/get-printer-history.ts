import { DateTime, Effect, Schema } from "effect"
import { HistoryHours, PrinterHistory } from "../../domain/models/printer-sample"
import { PrinterSampleRepository } from "../../domain/repositories/printer-sample-repository"
import { bucketMinutesFor, reduceSamples } from "../../domain/services/printer-sampling"

export const GetPrinterHistoryInput = Schema.Struct({
	// Defaults to 24 hours.
	hours: Schema.optionalKey(HistoryHours),
})
export type GetPrinterHistoryInput = typeof GetPrinterHistoryInput.Type

export const getPrinterHistory = ({ hours = 24 }: GetPrinterHistoryInput) =>
	Effect.gen(function* () {
		const samples = yield* PrinterSampleRepository
		const now = yield* DateTime.nowAsDate
		const found = yield* samples.findSince(new Date(now.getTime() - hours * 3_600_000))
		const bucketMinutes = bucketMinutesFor(hours)

		return new PrinterHistory({ hours, bucketMinutes, points: reduceSamples(found, bucketMinutes) })
	}).pipe(Effect.withSpan("getPrinterHistory"))
