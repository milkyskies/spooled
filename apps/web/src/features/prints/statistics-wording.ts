import type { ApartKind, RunTotals } from "@/models/print-statistics"

export const rateText = (totals: RunTotals) =>
	totals.successRatePercent === undefined
		? "No finished runs yet"
		: `${totals.successRatePercent}% succeeded`

export const runsText = (totals: RunTotals) => {
	const parts = [`${totals.completed} done`, `${totals.failed} failed`]

	if (totals.cancelled > 0) parts.push(`${totals.cancelled} cancelled`)

	return `${totals.runs} ${totals.runs === 1 ? "run" : "runs"}: ${parts.join(", ")}`
}

// Runs recorded without grams make the grams a lower bound.
export const gapText = (totals: RunTotals) => {
	const gaps: string[] = []

	if (totals.runsWithoutGrams > 0) {
		gaps.push(`${totals.runsWithoutGrams} without grams, so grams are at least this`)
	}

	if (totals.runsWithoutMinutes > 0) {
		gaps.push(`${totals.runsWithoutMinutes} without minutes, so hours are at least this`)
	}

	return gaps.length === 0 ? undefined : gaps.join("; ")
}

export const apartLabel = (kind: ApartKind) => {
	switch (kind) {
		case "review":
			return "Flagged for review"
		case "test":
			return "Test prints"
		case "personal":
			return "Personal prints"
		case "gift":
			return "Gifts"
		default: {
			const exhaustive: never = kind

			return exhaustive
		}
	}
}

const monthNames = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
]

// The month arrives as 2026-11.
export const monthLabel = (month: string) => {
	const [year, number] = month.split("-")
	const name = monthNames[Number(number) - 1]

	return name === undefined ? month : `${name} ${year}`
}

export const hoursText = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`
