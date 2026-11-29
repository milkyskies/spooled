import { Data } from "effect"
import type { ListedPrinterSlot } from "@/services/api/_generated/spooled"

export type SlotAssignment = "manual" | "auto" | "asked"

export class PrinterSlot extends Data.Class<{
	readonly slot: string
	readonly spoolId: string | undefined
	readonly filamentKey: string | undefined
	readonly reportedMaterial: string | undefined
	readonly reportedColourHex: string | undefined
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
			assignment: dto.assignment,
			candidateSpoolIds: dto.candidateSpoolIds,
		})
	}
}
