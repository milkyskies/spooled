import { formatMinutes } from "@/lib/format"
import type { Bed } from "@/models/bed"
import type { Nozzle } from "@/models/nozzle"
import type { JobPurpose, PrintJob, PrintOutcome } from "@/models/print-job"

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
