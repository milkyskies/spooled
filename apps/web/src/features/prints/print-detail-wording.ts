import { formatDayOfYear, formatGrams, japanClock, japanDay, yenOrUnknown } from "@/lib/format"
import type { PrintJob, PrintSource } from "@/models/print-job"

interface CostRow {
	readonly label: string
	readonly value: string
	readonly note: string | undefined
	readonly strong: boolean
}

export const gramsText = (grams: number | undefined) =>
	grams === undefined ? "Not recorded" : formatGrams(grams)

export const momentText = (moment: Date | undefined) =>
	moment === undefined ? "Not known" : `${formatDayOfYear(japanDay(moment))}, ${japanClock(moment)}`

export const sourceText = (source: PrintSource) => {
	switch (source) {
		case "printer":
			return "Reported by the printer"
		case "manual":
			return "Recorded by a person"
		default: {
			const exhaustive: never = source

			return exhaustive
		}
	}
}

const totalNote = (job: PrintJob) => {
	if (job.totalCostYen === undefined) return "The grams are not recorded"

	return job.minutes === undefined
		? "The filament alone, because the minutes are not known"
		: undefined
}

export const costRows = (job: PrintJob): ReadonlyArray<CostRow> => [
	{
		label: "Filament",
		value: yenOrUnknown(job.filamentCostYen),
		note: undefined,
		strong: false,
	},
	{
		label: "Electricity",
		value: yenOrUnknown(job.electricityCostYen),
		note: undefined,
		strong: false,
	},
	{ label: "Total", value: yenOrUnknown(job.totalCostYen), note: totalNote(job), strong: true },
]

// Undefined when the print needs no details.
export const missingText = (job: PrintJob) => {
	if (!job.needsDetails) return undefined

	return job.reviewNote ?? "The record does not say what is missing."
}

export const notesOf = (job: PrintJob): ReadonlyArray<string> =>
	[job.notes, job.needsDetails ? undefined : job.reviewNote].filter((note) => note !== undefined)
