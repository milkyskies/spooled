import type { PrinterSlot } from "@/models/printer-slot"
import type { Spool } from "@/models/spool"

export type SlotChoice =
	| { readonly kind: "here" }
	| { readonly kind: "free" }
	| { readonly kind: "replaces"; readonly spoolId: string }

// What putting the spool in a slot does to that slot, so the page can ask before it replaces another spool.
export const slotChoice = (slot: PrinterSlot, spool: Spool): SlotChoice => {
	if (slot.spoolId === spool.id) return { kind: "here" }

	if (slot.spoolId === undefined) return { kind: "free" }

	return { kind: "replaces", spoolId: slot.spoolId }
}

// An empty spool is asked about before it goes in a slot, because it holds no filament to print with.
export const needsAsking = (choice: SlotChoice, spool: Spool) =>
	choice.kind === "replaces" || (choice.kind === "free" && spool.status === "empty")
