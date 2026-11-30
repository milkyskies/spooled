import { Data } from "effect"
import type { OwnPrintsEncoded } from "@/services/api/_generated/spooled"

export class OwnPrints extends Data.Class<{
	readonly filamentCostYen: number
	readonly grams: number
	readonly printCount: number
}> {
	static fromApi(dto: OwnPrintsEncoded): OwnPrints {
		return new OwnPrints({
			filamentCostYen: dto.filamentCostYen,
			grams: dto.grams,
			printCount: dto.printCount,
		})
	}
}
