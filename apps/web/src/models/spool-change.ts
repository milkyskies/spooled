import { Data } from "effect"
import type { SpoolChangeEncoded, SpoolChangeEncodedKind } from "@/services/api/_generated/spooled"

export type SpoolChangeKind = SpoolChangeEncodedKind

// One row of a spool's list. The grams left on the spool are the sum of its rows.
export class SpoolChange extends Data.Class<{
	readonly id: string
	readonly kind: SpoolChangeKind
	readonly grams: number
	readonly leftGrams: number
	readonly at: Date
	readonly actor: string
	readonly reason: string | undefined
	readonly printJobId: string | undefined
}> {
	static fromApi(dto: SpoolChangeEncoded): SpoolChange {
		return new SpoolChange({
			id: dto.id,
			kind: dto.kind,
			grams: dto.grams,
			leftGrams: dto.leftGrams,
			at: new Date(dto.at),
			actor: dto.actor,
			reason: dto.reason ?? undefined,
			printJobId: dto.printJobId ?? undefined,
		})
	}
}
