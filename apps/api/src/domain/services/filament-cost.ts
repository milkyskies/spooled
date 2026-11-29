import type { PrintJobFilament } from "../models/print-job"
import type { Yen } from "../models/values"
import { type Fraction, fraction, roundToYen, sum, toHundredths } from "./fraction"

type PricedUsage = Pick<PrintJobFilament, "grams" | "spoolPriceYen" | "spoolNetGrams">

export const filamentCost = (usages: ReadonlyArray<PricedUsage>): Fraction =>
	sum(
		usages.map((usage) =>
			fraction(
				toHundredths(usage.grams) * BigInt(usage.spoolPriceYen),
				toHundredths(usage.spoolNetGrams),
			),
		),
	)

export const filamentCostYen = (usages: ReadonlyArray<PricedUsage>): Yen =>
	roundToYen(filamentCost(usages))
