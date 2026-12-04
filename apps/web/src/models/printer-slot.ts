import { Data } from "effect"
import type { ListedPrinterSlot } from "@/services/api/_generated/spooled"

export type SlotAssignment = "manual" | "auto" | "asked"

export class PrinterSlot extends Data.Class<{
	readonly slot: string
	readonly spoolId: string | undefined
	readonly filamentKey: string | undefined
	readonly reportedMaterial: string | undefined
	readonly reportedColourHex: string | undefined
	// The filament id the printer reports for the slot, which Studio sets from the preset's own id.
	readonly reportedPresetId: string | undefined
	// True while the printer reports the slot empty and spooled still keeps its spool, in case the AMS is only rereading.
	readonly checking: boolean
	readonly assignment: SlotAssignment
	readonly candidateSpoolIds: ReadonlyArray<string>
}> {
	static fromApi(dto: ListedPrinterSlot): PrinterSlot {
		return new PrinterSlot({
			slot: dto.slot,
			spoolId: dto.spoolId ?? undefined,
			filamentKey: dto.filamentKey ?? undefined,
			reportedMaterial: dto.reportedMaterial ?? undefined,
			reportedColourHex: dto.reportedColourHex ?? undefined,
			reportedPresetId: dto.reportedPresetId ?? undefined,
			checking: dto.emptySince !== null,
			assignment: dto.assignment,
			candidateSpoolIds: dto.candidateSpoolIds,
		})
	}
}

const amsLetters = "ABCD"

// The slot as the printer's screen and Bambu Studio name it: A2 for ams1-2, B1 for ams2-1, Ext for the external holder. spooled's own names, such as ams1-2, never reach the screen.
export const slotDisplayName = (slot: string): string => {
	if (slot === "external") return "Ext"

	if (slot === "external2") return "Ext 2"

	const ams = /^ams([1-4])-([1-4])$/u.exec(slot)
	const letter = ams?.[1] === undefined ? undefined : amsLetters[Number(ams[1]) - 1]

	if (letter !== undefined && ams?.[2] !== undefined) return `${letter}${ams[2]}`

	const ht = /^amsht([1-8])-1$/u.exec(slot)

	if (ht?.[1] !== undefined) return `AMS HT ${ht[1]}`

	return slot
}
