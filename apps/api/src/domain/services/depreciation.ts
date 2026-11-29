import type { CalendarDate, Yen } from "../models/values"
import { fraction, roundToYen } from "./fraction"

// Months counted from year 0, so subtracting two of them gives the months between.
const monthIndex = (date: CalendarDate): number =>
	Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

// Straight line by month, counting the month of purchase as the first one.
export const depreciationInYear = (
	asset: {
		readonly spentOn: CalendarDate
		readonly amountYen: Yen
		readonly depreciationYears: number
	},
	year: number,
): number => {
	const months = asset.depreciationYears * 12
	// Rounding the running total, and not each year's share, makes the years add up to exactly the price.
	const writtenOffBefore = (month: number): number => {
		const elapsed = Math.min(Math.max(month - monthIndex(asset.spentOn), 0), months)

		return roundToYen(fraction(BigInt(asset.amountYen) * BigInt(elapsed), BigInt(months)))
	}

	return writtenOffBefore((year + 1) * 12) - writtenOffBefore(year * 12)
}
