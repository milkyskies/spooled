import type {
	DriverFailure as DriverFailureEncoded,
	DriverFailureKind,
	DriverFailureRetry,
} from "@/services/api/_generated/spooled"

export interface DriverFailure {
	readonly kind: DriverFailureKind
	readonly message: string
	readonly retry: DriverFailureRetry
	readonly fix: string | undefined
}

export const driverFailureFromApi = (dto: DriverFailureEncoded): DriverFailure => ({
	kind: dto.kind,
	message: dto.message,
	retry: dto.retry,
	fix: dto.fix ?? undefined,
})

// Only a safe failure is offered again from the card; any other needs someone to fix something first, or must not be repeated at all.
export const canRetry = (failure: DriverFailure) => failure.retry === "safe"
