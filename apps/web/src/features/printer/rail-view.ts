import { formatJapanClock } from "@/lib/format"
import type { PlateClearance } from "@/models/plate-clearance"
import type { PrintJob } from "@/models/print-job"
import type { PrinterStatus } from "@/models/printer-status"

export interface LastPrint {
	readonly id: string
	readonly text: string
	readonly succeeded: boolean
}

export type RailView =
	| { readonly kind: "running" }
	| { readonly kind: "offline" }
	| {
			readonly kind: "on-bed"
			readonly headline: string
			readonly failed: boolean
			readonly onBed: string
			readonly warning: string | undefined
	  }
	| { readonly kind: "ready"; readonly last: LastPrint | undefined }

const outcomeWord = { success: "done", failed: "failed", cancelled: "stopped" } as const

const lastFinished = (jobs: ReadonlyArray<PrintJob> | undefined) =>
	jobs?.find((job) => job.finishedAt !== undefined)

export const lastPrintLine = (
	jobs: ReadonlyArray<PrintJob> | undefined,
	now: Date = new Date(),
): LastPrint | undefined => {
	const job = lastFinished(jobs)

	if (job?.finishedAt === undefined) return undefined

	const succeeded = job.outcome === "success"
	const mark = succeeded ? "✓" : "✗"

	return {
		id: job.id,
		text: `Last: ${job.title}, ${outcomeWord[job.outcome]} ${formatJapanClock(job.finishedAt, now)} ${mark}`,
		succeeded,
	}
}

// The moment spooled saw the print end, else the end the last recorded print carries.
const endedAt = (
	clearance: PlateClearance | undefined,
	jobs: ReadonlyArray<PrintJob> | undefined,
) =>
	clearance?.state === "not_cleared" && clearance.changedAt !== undefined
		? clearance.changedAt
		: lastFinished(jobs)?.finishedAt

// The X2D keeps reporting finished or failed until the next print starts, so the plate clearance decides whether the print is still on the bed. While the clearance loads, the print counts as still on the bed.
export const railView = (
	status: PrinterStatus,
	clearance: PlateClearance | undefined,
	jobs: ReadonlyArray<PrintJob> | undefined,
	now: Date = new Date(),
): RailView => {
	switch (status.state) {
		case "offline":
			return { kind: "offline" }
		case "printing":
		case "paused":
			return { kind: "running" }
		case "idle":
			return { kind: "ready", last: lastPrintLine(jobs, now) }
		case "finished":
		case "failed": {
			if (clearance?.state === "cleared") return { kind: "ready", last: lastPrintLine(jobs, now) }

			const failed = status.state === "failed"
			const word = failed ? "Failed" : "Done"
			const at = endedAt(clearance, jobs)
			const name = status.plate ?? lastFinished(jobs)?.title ?? "The print"

			return {
				kind: "on-bed",
				headline: at === undefined ? word : `${word} at ${formatJapanClock(at, now)}`,
				failed,
				onBed: `${name} is on the bed`,
				warning: failed ? "Remove all plastic from the plate" : undefined,
			}
		}
		default: {
			const _exhaustive: never = status.state
			return _exhaustive
		}
	}
}
