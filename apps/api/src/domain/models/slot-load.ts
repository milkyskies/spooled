import { Schema } from "effect"
import { SlotAssignment, SlotName } from "./printer-slot"
import { SpoolId } from "./spool"
import { FilamentKey } from "./values"

// Which spool a slot held at one moment, kept with a running print.
export const SlotLoad = Schema.Struct({
	slot: SlotName,
	assignment: SlotAssignment,
	spoolId: Schema.OptionFromNullOr(SpoolId),
	filamentKey: Schema.OptionFromNullOr(FilamentKey),
})
export type SlotLoad = typeof SlotLoad.Type
