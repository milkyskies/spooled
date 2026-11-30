import { Data } from "effect"
import type { CashTotalEncoded } from "@/services/api/_generated/spooled"

export class CashTotal extends Data.Class<{
	readonly inYen: number
	readonly outYen: number
	readonly netYen: number
}> {
	static fromApi(dto: CashTotalEncoded): CashTotal {
		return new CashTotal({ inYen: dto.inYen, outYen: dto.outYen, netYen: dto.netYen })
	}
}
