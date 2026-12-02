import { formatGrams, formatMinutes } from "@/lib/format"
import type { Bed } from "@/models/bed"
import type { Nozzle } from "@/models/nozzle"
import type { GramsEstimate, JobPurpose, PrintJob, PrintOutcome } from "@/models/print-job"

export const outcomeLabels: Record<PrintOutcome, string> = {
	success: "Finished",
	failed: "Failed",
	cancelled: "Cancelled",
}

export const jobPurposeLabels: Record<JobPurpose, string> = {
	stock: "for stock",
	personal: "for myself",
	gift: "a gift",
	test: "a test",
}

export const printFacts = (job: PrintJob) =>
	`${outcomeLabels[job.outcome]}, ${jobPurposeLabels[job.purpose]}`

export const printMinutesText = (minutes: number | undefined) => {
	if (minutes === undefined) return "—"

	return minutes === 0 ? "under 1 minute" : formatMinutes(minutes)
}

export const gramsText = (grams: number | undefined) =>
	grams === undefined ? "Not recorded" : formatGrams(grams)

export const printGramsText = (job: PrintJob, grams = job.grams) =>
	job.gramsEstimate === undefined || grams === undefined
		? gramsText(grams)
		: `about ${formatGrams(grams)}`

export const estimateReason = (estimate: GramsEstimate) => {
	switch (estimate) {
		case "plate":
			return "An estimate. These are the grams of the plate, because the file of this print was not read."
		case "progress":
			return "An estimate. The print stopped, so these are the grams of the file scaled to how far the print got."
		case "layers":
			return "An estimate. The print stopped, so these are the grams the file feeds up to the layer the print reached."
		case "layer-count":
			return "An estimate. The print stopped, so these are the grams of the plate times the share of layers printed."
		default: {
			const exhaustive: never = estimate

			return exhaustive
		}
	}
}

export const nameOfPart = (
	parts: ReadonlyArray<{ readonly key: string; readonly name: string }>,
	key: string | undefined,
) => (key === undefined ? undefined : (parts.find((part) => part.key === key)?.name ?? key))

export const printSetupText = (
	job: PrintJob,
	nozzles: ReadonlyArray<Nozzle>,
	beds: ReadonlyArray<Bed>,
) => {
	const left = nameOfPart(nozzles, job.leftNozzleKey)
	const right = nameOfPart(nozzles, job.rightNozzleKey)
	const bed = nameOfPart(beds, job.bedKey)

	const known = [
		left === undefined ? undefined : `Left: ${left}`,
		right === undefined ? undefined : `Right: ${right}`,
		bed === undefined ? undefined : `Build plate: ${bed}`,
	].filter((part) => part !== undefined)

	return known.length === 0 ? "Nozzles and build plate unknown" : known.join(" · ")
}
