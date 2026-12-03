import type { Failure } from "@/models/failure"
import type { PrintStartEncoded } from "@/services/api/_generated/spooled"

export type PrintStartState = "preparing" | "starting" | "started" | "failed"

export interface PrintStart {
	readonly queueEntryId: string
	readonly plateName: string
	readonly state: PrintStartState
	readonly error: Failure | undefined
	readonly mismatches: ReadonlyArray<string>
}

export const printStartFromApi = (dto: PrintStartEncoded): PrintStart => ({
	queueEntryId: dto.queueEntryId,
	plateName: dto.plateName,
	state: dto.state,
	error: dto.error ?? undefined,
	mismatches: dto.mismatches,
})
