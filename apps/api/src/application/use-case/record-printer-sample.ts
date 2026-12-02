import { DateTime, Duration, Effect, Option } from "effect"
import { PrinterSampleRepository } from "../../domain/repositories/printer-sample-repository"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { sampleOf } from "../../domain/services/printer-sampling"

// History older than this is deleted. The minimum is one day, because a retention of zero would delete everything.
export const historyKept = Duration.days(30)

// Stores the heaters as the printer last reported them, once for each minute that something is heating or printing.
export const recordPrinterSample = Effect.gen(function* () {
	const monitor = yield* PrinterMonitor
	const samples = yield* PrinterSampleRepository
	const now = yield* DateTime.nowAsDate
	const sample = sampleOf(yield* monitor.latest, now)

	if (Option.isNone(sample)) return

	yield* samples.insert(sample.value)
})

export const prunePrinterSamples = Effect.gen(function* () {
	const samples = yield* PrinterSampleRepository
	const now = yield* DateTime.nowAsDate

	yield* samples.deleteBefore(new Date(now.getTime() - Duration.toMillis(historyKept)))
})
