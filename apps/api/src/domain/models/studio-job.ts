import { Schema } from "effect"
import { categoryOf, DriverFailure } from "./driver-failure"
import { PrinterCommandState } from "./printer-command"
import { SlotName } from "./printer-slot"
import { SlotReadBack } from "./slot-read-back"
import { SpoolId } from "./spool"

// The AMS slots and the external spool holder as Studio's Device tab names them.
export const StudioSlot = Schema.Literals(["A1", "A2", "A3", "A4", "Ext"])
export type StudioSlot = typeof StudioSlot.Type

export const slotNameOf = (slot: StudioSlot): SlotName => {
	switch (slot) {
		case "A1":
			return SlotName.make("ams1-1")
		case "A2":
			return SlotName.make("ams1-2")
		case "A3":
			return SlotName.make("ams1-3")
		case "A4":
			return SlotName.make("ams1-4")
		case "Ext":
			return SlotName.make("external")
		default: {
			const _exhaustive: never = slot

			return _exhaustive
		}
	}
}

export const SetStudioSlotInput = Schema.Struct({
	slot: StudioSlot,
	preset: Schema.optionalKey(
		Schema.String.annotate({
			description: "The filament preset's name as Studio shows it. Give this or spoolId.",
		}),
	),
	spoolId: Schema.optionalKey(
		SpoolId.annotate({
			description:
				"A spool from the spool list. spooled sets the slot to the spool's preset for the fitted nozzle size and records the spool in the slot. Give this or preset.",
		}),
	),
})
export type SetStudioSlotInput = typeof SetStudioSlotInput.Type

export const StudioJobKind = Schema.Literals(["presets-import", "presets-delete", "slot-set"])
export type StudioJobKind = typeof StudioJobKind.Type

// A change to Bambu Studio's own setup made through the Studio driver. It stays pending until the proof arrives: Studio's user folder for presets, the printer's own report of the slot for a slot-set.
export class StudioJob extends Schema.Class<StudioJob>("StudioJob")({
	id: Schema.String,
	kind: StudioJobKind,
	state: PrinterCommandState,
	presets: Schema.Array(Schema.String).annotate({
		description:
			"The presets the job imports, deletes, or sets the slot to, by the name Studio shows.",
	}),
	slot: Schema.OptionFromNullOr(StudioSlot).annotate({
		description: "The slot a slot-set changes. Null for the other kinds.",
	}),
	readBack: Schema.OptionFromNullOr(SlotReadBack).annotate({
		description:
			"For a slot-set, what the printer must report for the slot and what it reported since. Null for the other kinds.",
	}),
	error: Schema.OptionFromNullOr(DriverFailure).annotate({
		description: "Why the job failed. Null unless failed.",
	}),
	requestedAt: Schema.Date,
	settledAt: Schema.OptionFromNullOr(Schema.Date),
}) {}

export class StudioPresets extends Schema.Class<StudioPresets>("StudioPresets")({
	listed: Schema.Array(Schema.String).annotate({
		description: "The studio filaments spooled lists now, by the name Studio shows.",
	}),
	held: Schema.Array(
		Schema.Struct({ name: Schema.String, filamentId: Schema.OptionFromNullOr(Schema.String) }),
	).annotate({ description: "The user filament presets in Studio's folder on the Mac." }),
	leftOver: Schema.Array(Schema.String).annotate({
		description:
			"Presets Studio holds with a spooled-style filament id that spooled no longer lists. These are the ones to delete.",
	}),
}) {}

export class StudioJobWaiting extends Schema.TaggedError<StudioJobWaiting>()(
	"StudioJobWaiting",
	{},
) {
	readonly category = "conflict"
	readonly retry = "safe"
	readonly fix = "Wait for the pending Studio job to settle"

	override get message() {
		return "Another Studio job is still pending"
	}
}

export class StudioJobRefused extends Schema.TaggedError<StudioJobRefused>()("StudioJobRefused", {
	reason: Schema.String,
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return this.reason
	}
}

// Studio's folder could not be read through the driver. The failure says why.
export class StudioPresetsUnreadable extends Schema.TaggedError<StudioPresetsUnreadable>()(
	"StudioPresetsUnreadable",
	{ error: DriverFailure },
) {
	get kind() {
		return this.error.kind
	}

	get category() {
		return categoryOf(this.error.kind)
	}

	get detail() {
		return this.error.detail
	}

	get retry() {
		return this.error.retry
	}

	get fix() {
		return this.error.fix
	}

	override get message() {
		return this.error.message
	}
}

export class PresetBundleNotFound extends Schema.TaggedError<PresetBundleNotFound>()(
	"PresetBundleNotFound",
	{ id: Schema.String },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No preset bundle ${this.id}`
	}
}
