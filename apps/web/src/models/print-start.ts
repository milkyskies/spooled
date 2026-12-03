import { type DriverFailure, driverFailureFromApi } from "@/models/driver-failure"
import type { PrintStartEncoded } from "@/services/api/_generated/spooled"

export type PrintStartState = "preparing" | "starting" | "started" | "failed"

export interface PrintStart {
	readonly queueEntryId: string
	readonly plateName: string
	readonly state: PrintStartState
	readonly error: DriverFailure | undefined
	readonly mismatches: ReadonlyArray<string>
}

export const printStartFromApi = (dto: PrintStartEncoded): PrintStart => ({
	queueEntryId: dto.queueEntryId,
	plateName: dto.plateName,
	state: dto.state,
	error: dto.error === null ? undefined : driverFailureFromApi(dto.error),
	mismatches: dto.mismatches,
})
