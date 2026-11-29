import { Data } from "effect"
import type { YearReportEncoded } from "@/services/api/_generated/spooled"

export class YearReport extends Data.Class<{
	readonly year: number
	readonly revenueYen: number
	readonly platformFeesYen: number
	readonly postageYen: number
	readonly spoolPurchasesYen: number
	readonly expensesYen: number
	readonly depreciationYen: number
	readonly profitYen: number
}> {
	static fromApi(dto: YearReportEncoded): YearReport {
		return new YearReport({
			year: dto.year,
			revenueYen: dto.revenueYen,
			platformFeesYen: dto.platformFeesYen,
			postageYen: dto.postageYen,
			spoolPurchasesYen: dto.spoolPurchasesYen,
			expensesYen: dto.expensesYen,
			depreciationYen: dto.depreciationYen,
			profitYen: dto.profitYen,
		})
	}
}
