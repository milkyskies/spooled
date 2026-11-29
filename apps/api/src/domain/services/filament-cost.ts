import { PrintJobDetail, type PrintJobFilament, type PrintJobRecord } from "../models/print-job"
import { Yen } from "../models/values"

const toHundredths = (grams: number): bigint => BigInt(Math.round(grams * 100))

// Usages are summed as exact fractions and rounded half up once, because floating point can land just under half a yen and round the wrong way.
export const filamentCostYen = (
	usages: ReadonlyArray<Pick<PrintJobFilament, "grams" | "spoolPriceYen" | "spoolNetGrams">>,
): Yen => {
	const total = usages.reduce(
		(sum, usage) => {
			const numerator = toHundredths(usage.grams) * BigInt(usage.spoolPriceYen)
			const denominator = toHundredths(usage.spoolNetGrams)

			return {
				numerator: sum.numerator * denominator + numerator * sum.denominator,
				denominator: sum.denominator * denominator,
			}
		},
		{ numerator: 0n, denominator: 1n },
	)

	return Yen.make(Number((total.numerator * 2n + total.denominator) / (total.denominator * 2n)))
}

export const withFilamentCost = (record: PrintJobRecord): PrintJobDetail =>
	new PrintJobDetail({ ...record, filamentCostYen: filamentCostYen(record.filaments) })
