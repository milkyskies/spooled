import { Data } from "effect"
import type { DesignEncoded } from "@/services/api/_generated/spooled"

export type DesignStatus = DesignEncoded["status"]

export class Design extends Data.Class<{
	readonly slug: string
	readonly name: string
	readonly status: DesignStatus
	readonly nextStep: string | undefined
	readonly notes: string | undefined
	readonly pictureUpdatedAt: string | undefined
}> {
	static fromApi(dto: DesignEncoded): Design {
		return new Design({
			slug: dto.slug,
			name: dto.name,
			status: dto.status,
			nextStep: dto.nextStep ?? undefined,
			notes: dto.notes ?? undefined,
			pictureUpdatedAt: dto.pictureUpdatedAt ?? undefined,
		})
	}
}
