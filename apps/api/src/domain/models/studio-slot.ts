import { Option, Schema } from "effect"
import { SlotName } from "./printer-slot"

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

// Studio's name for a slot spooled stores, or none for a slot Studio's Device tab does not show, such as the second external holder.
export const studioSlotOfName = (name: SlotName): Option.Option<StudioSlot> =>
	Option.fromNullishOr(StudioSlot.literals.find((slot) => slotNameOf(slot) === name))
