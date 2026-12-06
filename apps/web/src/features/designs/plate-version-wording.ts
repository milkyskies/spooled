import { format } from "date-fns"
import type { Measurement, Verdict, VersionSlice } from "@/models/plate-version"

export const verdictText = (verdict: Verdict): string => {
	switch (verdict) {
		case "untested":
			return "Not judged yet"
		case "works":
			return "Works"
		case "works-with-changes":
			return "Works with changes"
		case "failed":
			return "Failed"
		default: {
			const _exhaustive: never = verdict

			return _exhaustive
		}
	}
}

export const printsText = (count: number): string => {
	if (count === 0) return "Not printed"

	return count === 1 ? "1 print" : `${count} prints`
}

// The difference is worked out here, so the stored sizes stay as they were written.
export const differenceText = (measurement: Pick<Measurement, "designedMm" | "measuredMm">) => {
	const difference = Math.round((measurement.measuredMm - measurement.designedMm) * 1000) / 1000

	if (difference === 0) return "exact"

	return `${difference > 0 ? "+" : "−"}${Math.abs(difference)} mm`
}

// The first file of a version came with its model, so a later one changed only the settings.
export const sliceText = (slice: Pick<VersionSlice, "slicedAt" | "settingsOnly">) =>
	slice.settingsOnly
		? `settings changed ${format(slice.slicedAt, "d MMM")}`
		: `sliced ${format(slice.slicedAt, "d MMM HH:mm")}`

// A run pinned to a version sends that version's newest file, so a version with none cannot print again.
export const noFileText = (number: number) =>
	`No file kept for v${number}. Slice the plate again to print it.`

export const printAgainQuestion = (number: number) => `Print v${number} again?`
