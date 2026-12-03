import { Effect, Layer, Ref } from "effect"
import type { PrinterOrder } from "../../domain/models/printer-command"
import {
	type ControlRefused,
	DriverProgress,
	PrinterControl,
} from "../../domain/services/printer-control"

export type FakeDriver = {
	readonly sent: Ref.Ref<ReadonlyArray<PrinterOrder>>
	readonly progress: Ref.Ref<DriverProgress>
}

// A Studio driver that takes every command unless told to refuse, and reports the progress the test sets.
export const fakePrinterControl = (
	driver: FakeDriver,
	refusal?: Effect.Effect<never, ControlRefused>,
) =>
	Layer.succeed(PrinterControl, {
		setUp: true,
		send: (order) =>
			refusal ?? Ref.update(driver.sent, (sent) => [...sent, order]).pipe(Effect.as("driver-1")),
		progress: () => Ref.get(driver.progress),
	})

export const makeFakeDriver = Effect.gen(function* () {
	return {
		sent: yield* Ref.make<ReadonlyArray<PrinterOrder>>([]),
		progress: yield* Ref.make<DriverProgress>(DriverProgress.Running()),
	}
})
