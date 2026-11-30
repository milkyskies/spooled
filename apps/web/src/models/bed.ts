import { Data } from "effect"
import type { BedEncoded } from "@/services/api/_generated/spooled"

export type BedType = BedEncoded["bedType"]

export class Bed extends Data.Class<{
	readonly key: string
	readonly name: string
	readonly bedType: BedType
	readonly reportedId: string | undefined
	readonly notes: string | undefined
	readonly retired: boolean
}> {
	static fromApi(dto: BedEncoded): Bed {
		return new Bed({
			key: dto.key,
			name: dto.name,
			bedType: dto.bedType,
			reportedId: dto.reportedId ?? undefined,
			notes: dto.notes ?? undefined,
			retired: dto.retiredAt !== null,
		})
	}
}
