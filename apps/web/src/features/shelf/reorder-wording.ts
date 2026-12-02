import { formatDate } from "@/lib/format"
import type { ReorderRow } from "@/models/reorder"

export const needsAttention = (row: ReorderRow) =>
	row.state === "outSoon" || row.state === "low" || row.queueShortGrams > 0

export const rowsToShow = (rows: ReadonlyArray<ReorderRow>) => rows.filter(needsAttention)

const grams = (amount: number) => `${Math.round(amount).toLocaleString("en")} g`

export const rowLines = (row: ReorderRow): ReadonlyArray<string> => {
	const lines = [`${grams(row.stockGrams)} left`]

	if (row.daysLeft !== undefined) {
		lines.push(
			row.daysLeft < 1 ? "Less than a day of use" : `About ${Math.round(row.daysLeft)} days of use`,
		)
	}

	if (row.reorderBy !== undefined) {
		lines.push(`Order by ${formatDate(row.reorderBy)}`)
	}

	if (row.queueShortGrams > 0) {
		lines.push(`The queue needs ${grams(row.queueShortGrams)} more than is left`)
	}

	return lines
}
