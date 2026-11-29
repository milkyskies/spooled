import { Data, type Option } from "effect"
import type { SlotName } from "./printer-slot"

export type TrayReport = Data.TaggedEnum<{
	Empty: { readonly slot: SlotName }
	// A field the message omits keeps its stored value, and None is a field the printer reports as blank. An empty material is a tray holding a spool that nobody has named on the printer.
	Filled: {
		readonly slot: SlotName
		readonly material?: Option.Option<string>
		readonly colourHex?: Option.Option<string>
		readonly presetId?: Option.Option<string>
	}
}>
export const TrayReport = Data.taggedEnum<TrayReport>()

// What one message from the printer says about its trays.
export type AmsReport = {
	readonly trays: ReadonlyArray<TrayReport>
	// Trays the message does not list but marks as holding nothing. They matter only for a slot already stored.
	readonly vacated: ReadonlyArray<SlotName>
}
