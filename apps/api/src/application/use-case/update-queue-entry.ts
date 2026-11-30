import { Effect, Option, Schema, Struct } from "effect"
import { DueDateSetByOrder } from "../../domain/models/due-date-set-by-order"
import {
	type CheckedQueueEntry,
	QueueEntryId,
	QueuePriority,
	QueueStatus,
	runChecklist,
} from "../../domain/models/queue-entry"
import { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import { CalendarDate } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { untickedRun } from "../../domain/services/check-queue-entry"
import { getQueueEntry } from "./get-queue-entry"
import type { ReadinessServices } from "./readiness-services"

export const UpdateQueueEntryChanges = Schema.Struct({
	priority: Schema.optionalKey(
		QueuePriority.annotate({ description: "Higher prints first among entries due the same day." }),
	),
	dueOn: Schema.optionalKey(
		Schema.OptionFromNullOr(
			CalendarDate.annotate({
				description:
					"Omit to keep the date. Pass null to clear it. An entry for an order takes its date from the order.",
			}),
		),
	),
	status: Schema.optionalKey(
		QueueStatus.annotate({
			description:
				"printing while it is on the printer, cancelled to drop it. Recording the print job marks it done, so set done only for a run that is not recorded.",
		}),
	),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
	printAnyway: Schema.optionalKey(
		Schema.Boolean.annotate({
			description:
				"Print the run although its plate is not ready to print. Never set it unless the owner said to print anyway. Omit to keep it.",
		}),
	),
	plateWashed: Schema.optionalKey(runChecklist.plateWashed),
	rightPlateOn: Schema.optionalKey(runChecklist.rightPlateOn),
	levelingOn: Schema.optionalKey(runChecklist.levelingOn),
	firstLayerWatched: Schema.optionalKey(runChecklist.firstLayerWatched),
})

export const UpdateQueueEntryInput = Schema.Struct({
	id: QueueEntryId.annotate({ description: "The id of the entry, from ListQueue." }),
	...UpdateQueueEntryChanges.fields,
})
export type UpdateQueueEntryInput = typeof UpdateQueueEntryInput.Type

// Runs inside one transaction under the queue lock, so a print job recorded at the same moment cannot be overwritten.
const storeChanges = (input: UpdateQueueEntryInput) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository

		yield* queue.lock()

		const found = yield* queue.findById(input.id)

		if (Option.isNone(found)) {
			return yield* new QueueEntryNotFound({ id: input.id })
		}

		const { orderId, status } = found.value

		if (input.dueOn !== undefined && Option.isSome(orderId)) {
			return yield* new DueDateSetByOrder({ orderId: orderId.value })
		}

		// An entry moved out of done no longer belongs to the job that finished it.
		const reopened = input.status !== undefined && input.status !== status
		// An entry that goes back to waiting is run afresh, so what was ticked for the last run no longer holds.
		const requeued = reopened && input.status === "queued"

		yield* queue.update(input.id, {
			...(requeued ? untickedRun : {}),
			...Struct.omit(input, ["id"]),
			...(reopened ? { printJobId: Option.none() } : {}),
		})
	})

export const updateQueueEntry = (
	input: UpdateQueueEntryInput,
): Effect.Effect<
	CheckedQueueEntry,
	DbError | QueueEntryNotFound | DueDateSetByOrder,
	QueueRepository | OrderRepository | PlateRepository | ReadinessServices | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(storeChanges(input))

		return yield* getQueueEntry(input.id)
	}).pipe(Effect.withSpan("updateQueueEntry", { attributes: { "queue_entry.id": input.id } }))
