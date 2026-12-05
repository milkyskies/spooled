import { Data } from "effect"
import type { DesignEncoded } from "@/services/api/_generated/spooled"

export type DesignStatus = DesignEncoded["status"]

export class Design extends Data.Class<{
	readonly id: string
	readonly slug: string
	readonly name: string
	readonly status: DesignStatus
	readonly openTaskCount: number
	readonly firstOpenTask: string | undefined
	readonly notes: string | undefined
	readonly pictureUpdatedAt: string | undefined
}> {
	static fromApi(dto: DesignEncoded): Design {
		return new Design({
			id: dto.id,
			slug: dto.slug,
			name: dto.name,
			status: dto.status,
			openTaskCount: dto.openTaskCount,
			firstOpenTask: dto.firstOpenTask?.text,
			notes: dto.notes ?? undefined,
			pictureUpdatedAt: dto.pictureUpdatedAt ?? undefined,
		})
	}
}
