import { type DriverFailure, driverFailureFromApi } from "@/models/driver-failure"
import type {
	PresetSyncStatusEncoded,
	PresetSyncStatusEncodedState,
} from "@/services/api/_generated/spooled"

export interface PresetDifference {
	readonly preset: string
	readonly keys: ReadonlyArray<string>
}

export interface PresetSyncFailure {
	readonly failure: DriverFailure
	// Studio was only busy or out of reach, and the next trigger tries again by itself.
	readonly waiting: boolean
}

export interface PresetSyncStatus {
	readonly state: PresetSyncStatusEncodedState
	readonly checkedAt: Date | undefined
	readonly differences: ReadonlyArray<PresetDifference>
	readonly lastFailure: PresetSyncFailure | undefined
}

export const presetSyncFromApi = (dto: PresetSyncStatusEncoded): PresetSyncStatus => ({
	state: dto.state,
	checkedAt: dto.lastCheck === null ? undefined : new Date(dto.lastCheck.at),
	differences: dto.lastCheck?.differences ?? [],
	lastFailure:
		dto.lastFailure === null
			? undefined
			: { failure: driverFailureFromApi(dto.lastFailure.error), waiting: dto.lastFailure.waiting },
})

export const isSyncRunning = (status: PresetSyncStatus | null | undefined) =>
	status?.state === "checking" || status?.state === "syncing"
