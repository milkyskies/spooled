import { Schema } from "effect"
import { SlotName } from "./printer-slot"
import { OutsideFile, RunFileFilament } from "./run-file"
import { FilamentKey, Grams, Name, PositiveGrams } from "./values"

const filament = {
	filamentKey: FilamentKey,
	filamentName: Name,
	neededGrams: PositiveGrams.annotate({ description: "What one run of the plate uses." }),
}

const spoolSlot = {
	...filament,
	slot: SlotName,
	leftGrams: Grams.annotate({
		description: "What spooled has recorded as left on the spool in the slot, 0 when it is empty.",
	}),
}

// What spooled can say about one filament of a plate and the slot it comes from. It never stops a print started in Studio, but a start from spooled needs every line to pass.
export const SlotLine = Schema.TaggedUnion({
	Enough: spoolSlot,
	Short: spoolSlot,
	NoSpool: {
		slot: SlotName,
		waiting: Schema.Boolean.annotate({
			description:
				"True when the slot waits for someone to say which spool it holds. False when it holds no spool spooled knows.",
		}),
	},
	NoSlot: filament,
	Unknown: {
		reason: Schema.String.annotate({
			description: "Why the check did not run, such as that the plate's grams are not known.",
		}),
	},
	Outside: {
		filaments: Schema.Array(RunFileFilament).annotate({
			description:
				"What the file the printer was sent uses, empty until spooled has saved the file or when it holds more than one plate.",
		}),
		minutes: Schema.OptionFromNullOr(Schema.Int).annotate({
			description: "How long the file's slicer said the plate prints.",
		}),
		file: OutsideFile,
	},
}).annotate({
	description:
		"Enough: the spool in the slot holds what the plate needs. Short: it holds less. NoSpool: a slot the print uses has no spool known to spooled. NoSlot: no slot holds the filament. Unknown: the check could not run, which does not pass. Outside: the print was started outside spooled under a name no plate has, so nothing is checked and nothing warns.",
})
export type SlotLine = typeof SlotLine.Type

export const isWarning = (line: SlotLine): boolean =>
	!SlotLine.guards.Enough(line) && !SlotLine.guards.Outside(line)
