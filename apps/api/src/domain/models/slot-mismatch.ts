import { Schema } from "effect"
import { SlotName } from "./printer-slot"
import { SpoolId } from "./spool"
import { FilamentKey } from "./values"

export const MismatchReason = Schema.Literals(["material", "colour"])
export type MismatchReason = typeof MismatchReason.Type

export class SlotMismatch extends Schema.Class<SlotMismatch>("SlotMismatch")({
	slot: SlotName,
	spoolId: SpoolId,
	filamentKey: FilamentKey,
	filamentName: Schema.String,
	reason: MismatchReason.annotate({
		description:
			"material: the printer reports another material than the spool's filament. colour: the materials agree and the colours are clearly apart.",
	}),
	reported: Schema.String.annotate({
		description:
			"What the printer reports for the slot: the material as it reported it, or the colour as #rrggbb.",
	}),
	recorded: Schema.String.annotate({
		description:
			"What the spool's filament is recorded as: its material, or its colour as #rrggbb.",
	}),
}) {}
