import { Context, Effect, Layer, Option, Ref } from "effect"
import { blankReading, type PrinterReading } from "../models/live-printer-status"

export class PrinterMonitor extends Context.Service<
	PrinterMonitor,
	{
		readonly latest: Effect.Effect<PrinterReading>
		// The last reading of a print on the printer, kept while the printer is offline so its times outlive a dropped connection.
		readonly lastPrint: Effect.Effect<Option.Option<PrinterReading>>
		readonly publish: (reading: PrinterReading) => Effect.Effect<void>
	}
>()("PrinterMonitor") {}

const isOnPrinter = ({ state }: Pick<PrinterReading, "state">) =>
	state === "printing" || state === "paused"

// An offline printer may still be printing, so its last print stays until the printer reports something else.
const keptPrint = (
	kept: Option.Option<PrinterReading>,
	next: PrinterReading,
): Option.Option<PrinterReading> => {
	if (isOnPrinter(next)) return Option.some(next)

	return next.state === "offline" ? kept : Option.none()
}

// Holds the latest reading in memory. A process that runs no printer listener keeps reading offline.
export const PrinterMonitorLive = Layer.effect(
	PrinterMonitor,
	Effect.gen(function* () {
		const reading = yield* Ref.make(
			blankReading({ connected: false, state: "offline", updatedAt: Option.none() }),
		)

		const lastPrint = yield* Ref.make(Option.none<PrinterReading>())

		return PrinterMonitor.of({
			latest: Ref.get(reading),
			lastPrint: Ref.get(lastPrint),
			publish: (next) =>
				Ref.set(reading, next).pipe(
					Effect.andThen(Ref.update(lastPrint, (kept) => keptPrint(kept, next))),
				),
		})
	}),
)
