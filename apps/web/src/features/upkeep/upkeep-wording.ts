import type { UpkeepTask } from "@/models/upkeep"

export const hoursOf = (minutes: number) => `${Math.floor(minutes / 60)} h`

// Hours with one decimal, so a task that is 12 minutes short does not read as due.
const exactHours = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`

export const stateText = (task: UpkeepTask) => {
	switch (task.state) {
		case "due":
			return "Due"
		case "ok":
			return task.intervalHours === undefined
				? "No interval"
				: `${exactHours(Math.max(0, task.intervalHours * 60 - task.minutesSinceDone))} left`
		case "noInterval":
			return "No interval"
		default: {
			const exhaustive: never = task.state

			return exhaustive
		}
	}
}

export const intervalText = (task: UpkeepTask) =>
	task.intervalHours === undefined
		? "Never due: no interval set"
		: `Every ${task.intervalHours} h of printing. Source: ${task.intervalSource ?? "unknown"}`

export const sinceText = (task: UpkeepTask) =>
	`${exactHours(task.minutesSinceDone)} printed since ${task.lastDoneAt === undefined ? "it was added" : "last done"}`

export const gapText = (task: UpkeepTask) =>
	task.runsWithoutMinutes === 0
		? undefined
		: `${task.runsWithoutMinutes} ${task.runsWithoutMinutes === 1 ? "run has" : "runs have"} no minutes, so the hours are at least this`
