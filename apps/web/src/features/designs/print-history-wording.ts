import type { Bed } from "@/models/bed"
import type { Nozzle } from "@/models/nozzle"
import type { JobPurpose, PrintJob, PrintOutcome } from "@/models/print-job"

const outcomeLabels: Record<PrintOutcome, string> = {
	success: "Finished",
	failed: "Failed",
	cancelled: "Cancelled",
}

const jobPurposeLabels: Record<JobPurpose, string> = {
	stock: "for stock",
	personal: "for myself",
	gift: "a gift",
	test: "a test",
}

export const printFacts = (job: PrintJob) =>
	`${outcomeLabels[job.outcome]}, ${jobPurposeLabels[job.purpose]}`

const nameOf = (
	items: ReadonlyArray<{ readonly key: string; readonly name: string }>,
	key: string | undefined,
) => (key === undefined ? undefined : (items.find((item) => item.key === key)?.name ?? key))

export const printSetupText = (
	job: PrintJob,
	nozzles: ReadonlyArray<Nozzle>,
	beds: ReadonlyArray<Bed>,
) => {
	const left = nameOf(nozzles, job.leftNozzleKey)
	const right = nameOf(nozzles, job.rightNozzleKey)
	const bed = nameOf(beds, job.bedKey)

	const known = [
		left === undefined ? undefined : `Left: ${left}`,
		right === undefined ? undefined : `Right: ${right}`,
		bed === undefined ? undefined : `Build plate: ${bed}`,
	].filter((part) => part !== undefined)

	return known.length === 0 ? "Nozzles and build plate unknown" : known.join(" · ")
}
