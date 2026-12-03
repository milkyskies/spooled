import { Effect, Layer, Ref } from "effect"
import {
	type ControlRefused,
	type DriverCommand,
	DriverProgress,
	PrinterControl,
} from "../../domain/services/printer-control"

export type FakeDriver = {
	readonly sent: Ref.Ref<ReadonlyArray<DriverCommand>>
	readonly progress: Ref.Ref<DriverProgress>
	// What a print-prepare reports, apart from every other command.
	readonly prepared: Ref.Ref<DriverProgress>
}

// A Studio driver that takes every command unless told to refuse, and reports the progress the test sets.
export const fakePrinterControl = (
	driver: FakeDriver,
	refusal?: Effect.Effect<never, ControlRefused>,
) =>
	Layer.succeed(PrinterControl, {
		setUp: true,
		send: (command) =>
			refusal ?? Ref.modify(driver.sent, (sent) => [`driver-${sent.length}`, [...sent, command]]),
		progress: (id) =>
			Effect.gen(function* () {
				const sent = yield* Ref.get(driver.sent)
				const command = sent[Number(id.replace("driver-", ""))]

				return command?.kind === "print-prepare"
					? yield* Ref.get(driver.prepared)
					: yield* Ref.get(driver.progress)
			}),
	})

export const makeFakeDriver = Effect.gen(function* () {
	return {
		sent: yield* Ref.make<ReadonlyArray<DriverCommand>>([]),
		progress: yield* Ref.make<DriverProgress>(DriverProgress.Running()),
		prepared: yield* Ref.make<DriverProgress>(DriverProgress.Running()),
	}
})
