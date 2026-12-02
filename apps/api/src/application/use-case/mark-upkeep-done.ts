import { DateTime, Effect, Option, Schema } from "effect"
import { UpkeepLogEntry, UpkeepLogEntryId, UpkeepTaskId } from "../../domain/models/upkeep"
import { UpkeepTaskNotFound } from "../../domain/models/upkeep-errors"
import { Name, NonBlankText } from "../../domain/models/values"
import { UpkeepRepository } from "../../domain/repositories/upkeep-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { ownerMinutes } from "../../domain/services/upkeep"
import { ownerNameOf, readUpkeep } from "./get-upkeep"

export const MarkUpkeepDoneInput = Schema.Struct({
	taskId: UpkeepTaskId,
	comment: Schema.OptionFromOptionalNullOr(
		NonBlankText.annotate({ description: "What was done, such as a cold pull with Elegoo PETG." }),
	),
	doneBy: Name.annotate({
		description: "Who did it: owner for the owner, or the assistant's name such as Moss.",
	}),
})
export type MarkUpkeepDoneInput = typeof MarkUpkeepDoneInput.Type

export const OwnerUpkeepDonePayload = Schema.Struct({
	comment: MarkUpkeepDoneInput.fields.comment,
})

// An assistant must say what was done.
export const AssistantUpkeepDoneInput = Schema.Struct({
	taskId: UpkeepTaskId,
	comment: NonBlankText.annotate({
		description: "What was done, such as a cold pull with Elegoo PETG. Required for an assistant.",
	}),
	doneBy: Name.annotate({ description: "The assistant's name, such as Moss or Muse." }),
})

// The task's hours restart at zero because the log entry holds the owner's minutes at this moment.
export const markUpkeepDone = (input: MarkUpkeepDoneInput) =>
	Effect.gen(function* () {
		const upkeep = yield* UpkeepRepository
		const ids = yield* IdGenerator
		const now = yield* DateTime.nowAsDate
		const read = yield* readUpkeep
		const task = read.tasks.find((candidate) => candidate.id === input.taskId)

		if (task === undefined) return yield* new UpkeepTaskNotFound({ id: input.taskId })

		const entry = new UpkeepLogEntry({
			id: UpkeepLogEntryId.make(yield* ids.nextId()),
			taskId: Option.some(task.id),
			taskName: task.name,
			ownerName: ownerNameOf(task.owner, read.nozzles, read.beds),
			doneAt: now,
			minutesAtDone: ownerMinutes(task.owner, read.jobs, read.baseline).minutes,
			comment: input.comment,
			doneBy: input.doneBy,
		})

		yield* upkeep.insertLog(entry)

		return entry
	}).pipe(Effect.withSpan("markUpkeepDone"))
