import { Effect, Layer, Option, Ref } from "effect"
import { type DriverFailed, driverUnreachable } from "../../domain/models/driver-failure"
import {
	type DriverCommand,
	DriverProgress,
	type HeldPreset,
	type PresetComparison,
	type PresetToCompare,
	PrinterControl,
	type SystemPreset,
} from "../../domain/services/printer-control"

export type PresetSettings = Readonly<Record<string, unknown>>

export type FakeDriver = {
	readonly sent: Ref.Ref<ReadonlyArray<DriverCommand>>
	readonly progress: Ref.Ref<DriverProgress>
	// What a print-prepare reports, apart from every other command.
	readonly prepared: Ref.Ref<DriverProgress>
	readonly held: Ref.Ref<ReadonlyArray<HeldPreset>>
	readonly systemPresets: Ref.Ref<ReadonlyMap<string, SystemPreset>>
	// The settings of each preset in Studio's user folder, which comparePresets reads.
	readonly userFolder: Ref.Ref<ReadonlyMap<string, PresetSettings>>
	readonly comparisons: Ref.Ref<number>
	// False makes every call fail as DriverUnreachable, as a sleeping Mac does.
	readonly awake: Ref.Ref<boolean>
}

const compareWith = (
	folder: ReadonlyMap<string, PresetSettings>,
	presets: ReadonlyArray<PresetToCompare>,
): PresetComparison => ({
	missing: presets.filter((preset) => !folder.has(preset.name)).map((preset) => preset.name),
	differing: presets.flatMap((preset) => {
		const saved = folder.get(preset.name)

		if (saved === undefined) return []

		const keys = Object.entries(preset.settings)
			.filter(
				([key, value]) => key in saved && JSON.stringify(saved[key]) !== JSON.stringify(value),
			)
			.map(([key]) => key)

		return keys.length === 0 ? [] : [{ name: preset.name, keys }]
	}),
})

// A Studio driver that takes every command unless told to refuse, and reports the progress the test sets.
export const fakePrinterControl = (
	driver: FakeDriver,
	refusal?: Effect.Effect<never, DriverFailed>,
) => {
	const whileAwake = <A>(call: Effect.Effect<A, DriverFailed>) =>
		Ref.get(driver.awake).pipe(
			Effect.flatMap((awake) => (awake ? call : Effect.fail(driverUnreachable("asleep")))),
		)

	return Layer.succeed(PrinterControl, {
		setUp: true,
		send: (command) =>
			whileAwake(
				refusal ?? Ref.modify(driver.sent, (sent) => [`driver-${sent.length}`, [...sent, command]]),
			),
		progress: (id) =>
			Effect.gen(function* () {
				const sent = yield* Ref.get(driver.sent)
				const command = sent[Number(id.replace("driver-", ""))]

				return command?.kind === "print-prepare"
					? yield* Ref.get(driver.prepared)
					: yield* Ref.get(driver.progress)
			}),
		heldPresets: Ref.get(driver.held),
		comparePresets: (presets) =>
			whileAwake(
				Ref.update(driver.comparisons, (count) => count + 1).pipe(
					Effect.andThen(Ref.get(driver.userFolder)),
					Effect.map((folder) => compareWith(folder, presets)),
				),
			),
		reachable: whileAwake(Effect.void),
		systemPreset: (name) =>
			Ref.get(driver.systemPresets).pipe(
				Effect.map((presets) => Option.fromNullishOr(presets.get(name))),
			),
	})
}

export const makeFakeDriver = Effect.gen(function* () {
	return {
		sent: yield* Ref.make<ReadonlyArray<DriverCommand>>([]),
		progress: yield* Ref.make<DriverProgress>(DriverProgress.Running()),
		prepared: yield* Ref.make<DriverProgress>(DriverProgress.Running()),
		held: yield* Ref.make<ReadonlyArray<HeldPreset>>([]),
		systemPresets: yield* Ref.make<ReadonlyMap<string, SystemPreset>>(new Map()),
		userFolder: yield* Ref.make<ReadonlyMap<string, PresetSettings>>(new Map()),
		comparisons: yield* Ref.make(0),
		awake: yield* Ref.make(true),
	}
})
