import { Effect, Layer, Option, Ref } from "effect"
import type { DriverFailed } from "../../domain/models/driver-failure"
import {
	type DriverCommand,
	DriverProgress,
	type HeldPreset,
	PrinterControl,
	type SystemPreset,
} from "../../domain/services/printer-control"

export type FakeDriver = {
	readonly sent: Ref.Ref<ReadonlyArray<DriverCommand>>
	readonly progress: Ref.Ref<DriverProgress>
	// What a print-prepare reports, apart from every other command.
	readonly prepared: Ref.Ref<DriverProgress>
	readonly held: Ref.Ref<ReadonlyArray<HeldPreset>>
	readonly systemPresets: Ref.Ref<ReadonlyMap<string, SystemPreset>>
}

// A Studio driver that takes every command unless told to refuse, and reports the progress the test sets.
export const fakePrinterControl = (
	driver: FakeDriver,
	refusal?: Effect.Effect<never, DriverFailed>,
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
		heldPresets: Ref.get(driver.held),
		systemPreset: (name) =>
			Ref.get(driver.systemPresets).pipe(
				Effect.map((presets) => Option.fromNullishOr(presets.get(name))),
			),
	})

export const makeFakeDriver = Effect.gen(function* () {
	return {
		sent: yield* Ref.make<ReadonlyArray<DriverCommand>>([]),
		progress: yield* Ref.make<DriverProgress>(DriverProgress.Running()),
		prepared: yield* Ref.make<DriverProgress>(DriverProgress.Running()),
		held: yield* Ref.make<ReadonlyArray<HeldPreset>>([]),
		systemPresets: yield* Ref.make<ReadonlyMap<string, SystemPreset>>(new Map()),
	}
})
