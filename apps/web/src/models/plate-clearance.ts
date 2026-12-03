import type { PlateClearanceEncoded } from "@/services/api/_generated/spooled"

export type PlateClearanceState = "cleared" | "not_cleared" | "unknown" | "in_use"

export type PlateClearer =
	| { readonly kind: "owner" }
	| { readonly kind: "agent"; readonly name: string }

export interface PlateClearance {
	readonly state: PlateClearanceState
	readonly clearedBy: PlateClearer | undefined
	readonly changedAt: Date | undefined
}

export const plateClearanceFromApi = (dto: PlateClearanceEncoded): PlateClearance => ({
	state: dto.state,
	clearedBy:
		dto.clearedBy === null
			? undefined
			: dto.clearedBy.kind === "owner"
				? { kind: "owner" }
				: { kind: "agent", name: dto.clearedBy.name },
	changedAt: dto.changedAt === null ? undefined : new Date(dto.changedAt),
})
