import { Data } from "effect"
import type { SlotMismatchEncoded } from "@/services/api/_generated/spooled"

export type MismatchReason = "material" | "colour"

export class SlotMismatch extends Data.Class<{
	readonly slot: string
	readonly spoolId: string
	readonly filamentName: string
	readonly reason: MismatchReason
	readonly reported: string
	readonly recorded: string
}> {
	static fromApi(dto: SlotMismatchEncoded): SlotMismatch {
		return new SlotMismatch({
			slot: dto.slot,
			spoolId: dto.spoolId,
			filamentName: dto.filamentName,
			reason: dto.reason,
			reported: dto.reported,
			recorded: dto.recorded,
		})
	}
}
