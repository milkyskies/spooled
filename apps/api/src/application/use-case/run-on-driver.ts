import { Effect, Schedule } from "effect"
import { type DriverCommand, PrinterControl } from "../../domain/services/printer-control"

const driverPoll = "1 second"

// Sends the command and waits until the driver stops running it. A check that cannot reach the driver is tried again until the caller's time runs out.
export const runOnDriver = (command: DriverCommand) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const id = yield* control.send(command)

		return yield* control.progress(id).pipe(
			Effect.retry(Schedule.spaced(driverPoll)),
			Effect.repeat({
				schedule: Schedule.spaced(driverPoll),
				while: (reached) => reached._tag === "Running",
			}),
		)
	})
