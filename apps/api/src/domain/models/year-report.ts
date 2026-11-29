import { Schema } from "effect"

export const Year = Schema.Int.check(Schema.isBetween({ minimum: 2000, maximum: 9999 }))

const total = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export class YearReport extends Schema.Class<YearReport>("YearReport")({
	year: Year,
	revenueYen: total,
	platformFeesYen: total,
	postageYen: total,
	spoolPurchasesYen: total,
	expensesYen: total,
	depreciationYen: total,
	// Negative in a year that spent more than it earned.
	profitYen: Schema.Int,
}) {}
