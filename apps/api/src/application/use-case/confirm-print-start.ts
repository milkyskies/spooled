import { DateTime, Effect, Option } from "effect"
import type { PrinterReading } from "../../domain/models/live-printer-status"
import { PrintStart } from "../../domain/models/print-start"
import { PrintStarts } from "../../domain/services/print-starts"

// Called with every reading built from a printer report. Only a report of the run's own plate running proves the start. A start linked to its run was confirmed by the link.
export const confirmPrintStart = (reading: PrinterReading) =>
	Effect.gen(function* () {
		const starts = yield* PrintStarts
		const latest = yield* starts.latest
		const confirmed = Option.filter(
			latest,
			(start) =>
				Option.isNone(start.runFirstSeenAt) &&
				start.state === "starting" &&
				reading.state === "printing" &&
				Option.contains(reading.plate, start.plateName),
		)

		if (Option.isNone(confirmed)) return

		const settledAt = yield* DateTime.nowAsDate

		yield* starts.update(
			confirmed.value.id,
			(current) =>
				new PrintStart({ ...current, state: "started", settledAt: Option.some(settledAt) }),
		)
	})
