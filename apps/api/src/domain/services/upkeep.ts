import { Array as Arr, Option } from "effect"
import type { PrintJob } from "../models/print-job"
import type { UpkeepLogEntry, UpkeepOwner, UpkeepState, UpkeepTask } from "../models/upkeep"

export interface OwnerMinutes {
	readonly minutes: number
	readonly runsWithoutMinutes: number
}

const ranOn = (
	owner: UpkeepOwner,
	job: Pick<PrintJob, "leftNozzleId" | "rightNozzleId" | "bedId">,
) => {
	switch (owner._tag) {
		case "Printer":
			return true
		case "Nozzle":
			return (
				Option.contains(job.leftNozzleId, owner.nozzleId) ||
				Option.contains(job.rightNozzleId, owner.nozzleId)
			)
		case "Bed":
			return Option.contains(job.bedId, owner.bedId)
		default: {
			const exhaustive: never = owner

			return exhaustive
		}
	}
}

// Failed and cancelled runs count too, because the machine moved. The baseline belongs to the printer only.
export const ownerMinutes = (
	owner: UpkeepOwner,
	jobs: ReadonlyArray<Pick<PrintJob, "minutes" | "leftNozzleId" | "rightNozzleId" | "bedId">>,
	printerBaselineMinutes: number,
): OwnerMinutes => {
	const ran = jobs.filter((job) => ranOn(owner, job))

	return {
		minutes:
			Arr.getSomes(ran.map((job) => job.minutes)).reduce((total, minutes) => total + minutes, 0) +
			(owner._tag === "Printer" ? printerBaselineMinutes : 0),
		runsWithoutMinutes: ran.filter((job) => Option.isNone(job.minutes)).length,
	}
}

export const lastDone = (task: Pick<UpkeepTask, "id">, log: ReadonlyArray<UpkeepLogEntry>) =>
	Arr.findFirst(
		log.toSorted((a, b) => b.doneAt.getTime() - a.doneAt.getTime()),
		(entry) => Option.contains(entry.taskId, task.id),
	)

export const minutesSinceDone = (total: number, done: Option.Option<UpkeepLogEntry>) =>
	Math.max(
		0,
		total - Option.match(done, { onNone: () => 0, onSome: (entry) => entry.minutesAtDone }),
	)

// A task is due at exactly its interval and never without one.
export const upkeepState = (
	task: Pick<UpkeepTask, "intervalHours">,
	sinceMinutes: number,
): UpkeepState =>
	Option.match(task.intervalHours, {
		onNone: () => "noInterval",
		onSome: (hours) => (sinceMinutes >= hours * 60 ? "due" : "ok"),
	})

// True when the task has reached its interval and the minutes of one print are what took it there.
export const crossedInterval = (
	task: Pick<UpkeepTask, "intervalHours">,
	totalMinutes: number,
	printMinutes: number,
	done: Option.Option<UpkeepLogEntry>,
) => {
	const after = minutesSinceDone(totalMinutes, done)

	return (
		printMinutes > 0 &&
		upkeepState(task, after) === "due" &&
		upkeepState(task, after - printMinutes) !== "due"
	)
}
