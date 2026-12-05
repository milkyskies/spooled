import { Effect, Option, Schema, Struct } from "effect"
import { DueDateSetByOrder } from "../../domain/models/due-date-set-by-order"
import type { PlateId } from "../../domain/models/plate-id"
import { PlateVersionId } from "../../domain/models/plate-version"
import { PlateVersionNotFound } from "../../domain/models/plate-version-not-found"
import {
	type CheckedQueueEntry,
	PinnedPlace,
	QueueEntryId,
	type QueuePin,
	QueuePriority,
	QueueStatus,
	runChecklist,
} from "../../domain/models/queue-entry"
import { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import { CalendarDate, Moment } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { untickedRun } from "../../domain/services/check-queue-entry"
import { getQueueEntry } from "./get-queue-entry"
import type { ReadinessServices } from "./readiness-services"

export const UpdateQueueEntryChanges = Schema.Struct({
	priority: Schema.optionalKey(
		QueuePriority.annotate({
			description:
				"Higher wins a tie between runs the planner would place alike. To put a run at a place in the order, pin it.",
		}),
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
	pin: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.Union([
				Schema.Struct({
					kind: Schema.Literal("place"),
					place: PinnedPlace.annotate({
						description: "The place in the order, counting from 1 behind the run on the printer.",
					}),
				}),
				Schema.Struct({
					kind: Schema.Literal("startAt"),
					notBefore: Moment.annotate({
						description: "The run starts no earlier than this, and only inside the owner's hours.",
					}),
				}),
			]).annotate({
				description:
					"Pin the run where the owner dragged it, and the planner arranges every other run around it. Pass null to remove the pin and let spooled plan the run. Omit to keep it. Pin only when the owner says where a run goes.",
			}),
		),
	),
	pinnedVersionId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			PlateVersionId.annotate({
				description:
					"Print this older version of the run's plate, by its id from ListPlateVersions, instead of the newest. Pass null to follow the newest version again. Omit to keep it. Pin a version only when the owner asks for it.",
			}),
		),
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

const pinColumns = (pin: Option.Option<QueuePin>) =>
	Option.match(pin, {
		onNone: () => ({ pinnedPlace: Option.none(), pinnedStartAt: Option.none() }),
		onSome: (pinned) =>
			pinned.kind === "place"
				? { pinnedPlace: Option.some(pinned.place), pinnedStartAt: Option.none() }
				: { pinnedPlace: Option.none(), pinnedStartAt: Option.some(pinned.notBefore) },
	})

// A run prints only versions of its own plate.
const requireVersionOfRun = (versionId: PlateVersionId, plateId: Option.Option<PlateId>) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository
		const version = yield* versions.findById(versionId)

		if (!Option.exists(version, (found) => Option.contains(plateId, found.plateId))) {
			return yield* new PlateVersionNotFound({ id: versionId })
		}
	})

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

		if (input.pinnedVersionId !== undefined && Option.isSome(input.pinnedVersionId)) {
			yield* requireVersionOfRun(input.pinnedVersionId.value, found.value.plateId)
		}

		// An entry moved out of done no longer belongs to the job that finished it.
		const reopened = input.status !== undefined && input.status !== status
		// An entry that goes back to waiting is run afresh, so what was ticked for the last run no longer holds.
		const requeued = reopened && input.status === "queued"

		yield* queue.update(input.id, {
			...(requeued ? untickedRun : {}),
			...Struct.omit(input, ["id", "pin"]),
			...(input.pin === undefined ? {} : pinColumns(input.pin)),
			...(reopened ? { printJobId: Option.none() } : {}),
		})
	})

export const updateQueueEntry = (
	input: UpdateQueueEntryInput,
): Effect.Effect<
	CheckedQueueEntry,
	DbError | QueueEntryNotFound | DueDateSetByOrder | PlateVersionNotFound,
	| QueueRepository
	| OrderRepository
	| PlateRepository
	| PlateVersionRepository
	| ReadinessServices
	| Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(storeChanges(input))

		return yield* getQueueEntry(input.id)
	}).pipe(Effect.withSpan("updateQueueEntry", { attributes: { "queue_entry.id": input.id } }))
