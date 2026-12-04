import { Context, Data, Effect, Layer, type Option } from "effect"
import { DriverFailed, type DriverFailure } from "../models/driver-failure"
import type { PlateObject } from "../models/plate-objects"
import type { StudioMappingRow } from "../models/print-start"
import type { ButtonKind, FeedOrder, ObjectIds } from "../models/printer-command"
import type { StudioSlot } from "../models/studio-slot"

// What spooled asks the driver to do. A print starts in two steps: print-prepare opens the file and its Send dialog and stops there, so spooled can check the dialog's slots before print-send presses Send.
export type DriverCommand =
	| { readonly kind: ButtonKind }
	// objects is every object of the printing plate, so the driver can tell Studio's rows apart, which name copies of one part alike.
	| {
			readonly kind: "skip-objects"
			readonly objectIds: ObjectIds
			readonly objects: readonly [PlateObject, ...Array<PlateObject>]
	  }
	| { readonly kind: "print-prepare"; readonly fileUrl: string; readonly plate: number }
	| { readonly kind: "print-send"; readonly prepareId: string }
	| { readonly kind: "print-cancel"; readonly prepareId: string }
	| { readonly kind: "presets-import"; readonly fileUrl: string }
	| { readonly kind: "presets-delete"; readonly names: readonly [string, ...Array<string>] }
	| { readonly kind: "slot-set"; readonly slot: StudioSlot; readonly preset: string }
	| FeedOrder

// How far the driver got with a command. Sent means the click went through, not that the printer obeyed. Prepared is a finished print-prepare, with the slots its Send dialog shows.
export type DriverProgress = Data.TaggedEnum<{
	Running: object
	Sent: object
	Prepared: {
		readonly prepareId: string
		readonly mapping: ReadonlyArray<StudioMappingRow>
	}
	Failed: { readonly failure: DriverFailure }
}>
export const DriverProgress = Data.taggedEnum<DriverProgress>()

// A filament preset Studio keeps in its user folder on the Mac.
export type HeldPreset = { readonly name: string; readonly filamentId: Option.Option<string> }

// A Studio system preset with its parents merged in, and the version of the vendor bundle it came from.
export type SystemPreset = {
	readonly version: string
	readonly settings: Readonly<Record<string, unknown>>
}

// A preset as spooled would import it, by the name Studio shows.
export type PresetToCompare = {
	readonly name: string
	readonly settings: Readonly<Record<string, unknown>>
}

// What Studio's user folder lacks of the presets compared, or holds with other settings, by preset and key.
export type PresetComparison = {
	readonly missing: ReadonlyArray<string>
	readonly differing: ReadonlyArray<{ readonly name: string; readonly keys: ReadonlyArray<string> }>
}

// The way a command reaches the printer. The Studio driver clicks Bambu Studio's own buttons, because the printer obeys only commands that Bambu's software signs.
export class PrinterControl extends Context.Service<
	PrinterControl,
	{
		readonly setUp: boolean
		// The driver's id for the command.
		readonly send: (command: DriverCommand) => Effect.Effect<string, DriverFailed>
		readonly progress: (id: string) => Effect.Effect<DriverProgress, DriverFailed>
		readonly heldPresets: Effect.Effect<ReadonlyArray<HeldPreset>, DriverFailed>
		// Reads Studio's user folder only, so it needs neither Studio's window nor the driver's command slot.
		readonly comparePresets: (
			presets: ReadonlyArray<PresetToCompare>,
		) => Effect.Effect<PresetComparison, DriverFailed>
		// Succeeds when the driver answers at all, whatever state Studio is in.
		readonly reachable: Effect.Effect<void, DriverFailed>
		// None when Studio has no system preset of that name.
		readonly systemPreset: (
			name: string,
		) => Effect.Effect<Option.Option<SystemPreset>, DriverFailed>
	}
>()("PrinterControl") {}

const notSetUp = Effect.fail(
	new DriverFailed({
		failure: {
			kind: "StudioMissing",
			message: "Printer control is not set up",
			retry: "after-fix",
			fix: "Set STUDIO_DRIVER_URL and STUDIO_DRIVER_TOKEN on the server",
		},
	}),
)

export const PrinterControlOff = Layer.succeed(PrinterControl, {
	setUp: false,
	send: () => notSetUp,
	progress: () => notSetUp,
	heldPresets: notSetUp,
	comparePresets: () => notSetUp,
	reachable: notSetUp,
	systemPreset: () => notSetUp,
})
