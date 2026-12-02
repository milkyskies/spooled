import { Effect, Option } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import type { PrintJob } from "../../domain/models/print-job"
import { alertKeys } from "../../domain/services/alert-keys"
import { crossedInterval, lastDone, ownerMinutes } from "../../domain/services/upkeep"
import { ownerNameOf, readUpkeep } from "./get-upkeep"
import { raiseAlert } from "./raise-alert"

// Alerts for the tasks that this print brought to their interval. A task already past its interval was announced by an earlier print.
export const alertDueUpkeep = (
	job: Pick<PrintJob, "minutes" | "leftNozzleId" | "rightNozzleId" | "bedId">,
) =>
	Effect.gen(function* () {
		const read = yield* readUpkeep

		yield* Effect.forEach(
			read.tasks,
			(task) => {
				const done = lastDone(task, read.log)
				const total = ownerMinutes(task.owner, read.jobs, read.baseline).minutes
				const fromThisPrint = ownerMinutes(task.owner, [job], 0).minutes

				if (!crossedInterval(task, total, fromThisPrint, done)) return Effect.void

				return raiseAlert({
					event: "upkeepDue",
					key: alertKeys.upkeep(
						task.id,
						Option.match(done, { onNone: () => task.createdAt, onSome: (entry) => entry.doneAt }),
					),
					subject: AlertSubject.cases.UpkeepDue.make({
						taskName: task.name,
						ownerName: ownerNameOf(task.owner, read.nozzles, read.beds),
					}),
				})
			},
			{ discard: true },
		)
	}).pipe(Effect.withSpan("alertDueUpkeep"))
