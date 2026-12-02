import { Effect, Option, Schema } from "effect"
import type { PrintEvent } from "../../domain/models/print-event"
import { PrintJobId } from "../../domain/models/print-job-id"
import { ActionRepository } from "../../domain/repositories/action-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"

export const ListPrintEventsInput = Schema.Struct({
	printJobId: PrintJobId.annotate({ description: "The id of the print job, from ListPrintJobs." }),
})
export type ListPrintEventsInput = typeof ListPrintEventsInput.Type

// The facts about one print, oldest first: its start, found by the printer's id for the job, and its end.
export const listPrintEvents = (
	input: ListPrintEventsInput,
): Effect.Effect<ReadonlyArray<PrintEvent>, DbError, ActionRepository | PrintJobRepository> =>
	Effect.gen(function* () {
		const repository = yield* ActionRepository
		const printJobs = yield* PrintJobRepository
		const job = yield* printJobs.findById(input.printJobId)
		const printerJobId = job.pipe(Option.flatMap((found) => found.printerJobId))

		return yield* repository.findEvents({
			printJobId: input.printJobId,
			...(Option.isSome(printerJobId) ? { printerJobId: printerJobId.value } : {}),
		})
	}).pipe(Effect.withSpan("listPrintEvents"))
