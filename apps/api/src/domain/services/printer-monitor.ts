import { Context, Effect, Layer, Option, Ref } from "effect"
import { blankReading, type PrinterReading } from "../models/live-printer-status"

export class PrinterMonitor extends Context.Service<
	PrinterMonitor,
	{
		readonly latest: Effect.Effect<PrinterReading>
		readonly publish: (reading: PrinterReading) => Effect.Effect<void>
	}
>()("PrinterMonitor") {}

// Holds the latest reading in memory. A process that runs no printer listener keeps reading offline.
export const PrinterMonitorLive = Layer.effect(
	PrinterMonitor,
	Effect.gen(function* () {
		const reading = yield* Ref.make(
			blankReading({ connected: false, state: "offline", updatedAt: Option.none() }),
		)

		return PrinterMonitor.of({
			latest: Ref.get(reading),
			publish: (next) => Ref.set(reading, next),
		})
	}),
)
