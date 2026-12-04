import { canRetry, type Failure } from "@/models/failure"
import type { Filament } from "@/models/filament"
import type { PrinterSlot } from "@/models/printer-slot"
import { type StudioJob, type StudioSlot, studioSlotOf } from "@/models/studio-job"

// One place on the printer the Printer tab draws: an AMS slot or an external holder.
export interface SlotTile {
	// spooled's name for the slot, such as ams1-2.
	readonly name: string
	readonly title: string
	// Studio's name for the slot, or undefined for a holder Studio's Device tab does not show, which spooled cannot set or feed.
	readonly studio: StudioSlot | undefined
}

const amsAndExternal: ReadonlyArray<string> = ["ams1-1", "ams1-2", "ams1-3", "ams1-4", "external"]

const titleOf = (name: string) => (name === "external2" ? "Ext 2" : (studioSlotOf(name) ?? name))

// A1 to A4 and Ext always, and Ext 2 only once the printer has reported the second holder.
export const slotTiles = (slots: ReadonlyArray<PrinterSlot>): ReadonlyArray<SlotTile> => {
	const names = slots.some((slot) => slot.slot === "external2")
		? [...amsAndExternal, "external2"]
		: amsAndExternal

	return names.map((name) => ({ name, title: titleOf(name), studio: studioSlotOf(name) }))
}

const sameText = (one: string, other: string) => one.toLowerCase() === other.toLowerCase()

// The printer's report of the slot already names the spool's filament: its Studio id and its material.
export const reportShows = (slot: PrinterSlot, filament: Filament) =>
	slot.reportedPresetId !== undefined &&
	sameText(slot.reportedPresetId, filament.studioId) &&
	slot.reportedMaterial !== undefined &&
	sameText(slot.reportedMaterial, filament.material)

export type SlotPrinterState =
	| { readonly kind: "setting" }
	| { readonly kind: "set" }
	| { readonly kind: "failed"; readonly failure: Failure; readonly retry: boolean }
	| { readonly kind: "differs"; readonly reported: string | undefined }
	| { readonly kind: "none" }

interface SlotStateInput {
	readonly slot: PrinterSlot | undefined
	readonly filament: Filament | undefined
	readonly write: StudioJob | undefined
	readonly sending: boolean
}

const failedOf = (write: StudioJob | undefined): SlotPrinterState | undefined =>
	write?.state === "failed" && write.error !== undefined
		? { kind: "failed", failure: write.error, retry: canRetry(write.error) }
		: undefined

// What the printer holds for the slot against the spool spooled records there. A failed write for this very spool outranks the report, because a colour can be lost while the filament id matches; an older failure gives way once the report matches.
export const slotPrinterState = (input: SlotStateInput): SlotPrinterState => {
	const { slot, filament, write } = input

	if (input.sending || write?.state === "pending") return { kind: "setting" }

	const failed = failedOf(write)
	const spoolId = slot?.spoolId

	if (failed !== undefined && spoolId !== undefined && write?.spoolId === spoolId) return failed

	if (slot !== undefined && filament !== undefined && reportShows(slot, filament))
		return { kind: "set" }

	if (failed !== undefined) return failed

	if (spoolId !== undefined && filament !== undefined)
		return { kind: "differs", reported: slot?.reportedMaterial }

	return { kind: "none" }
}
