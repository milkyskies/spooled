import { Option } from "effect"
import type { PrintJobRecord } from "../models/print-job"
import type { QueueRun } from "../repositories/queue-repository"

// Whether the print, with the result it has now, may have advanced one of these entries. A success is stored on the entry it finished. A failed or cancelled print leaves no trace on the entry it put back, so any entry counts that was open when the print was recorded.
export const mayHaveAdvanced = (
	job: Pick<PrintJobRecord, "id" | "outcome" | "createdAt">,
	runs: ReadonlyArray<QueueRun>,
) =>
	runs.some(({ createdAt, finishedBy }) => {
		switch (job.outcome) {
			case "success":
				return Option.exists(finishedBy, (finishing) => finishing.id === job.id)
			case "failed":
			case "cancelled":
				return (
					createdAt <= job.createdAt &&
					Option.match(finishedBy, {
						onNone: () => true,
						onSome: (finishing) => finishing.createdAt >= job.createdAt,
					})
				)
			default: {
				const exhaustive: never = job.outcome

				return exhaustive
			}
		}
	})
