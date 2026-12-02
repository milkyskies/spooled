import type { Measurement, Verdict } from "@/models/plate-version"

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
