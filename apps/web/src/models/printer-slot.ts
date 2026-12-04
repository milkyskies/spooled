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
