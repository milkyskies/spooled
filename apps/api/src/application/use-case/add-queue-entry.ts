import { Effect, Option, Schema } from "effect"
import { DueDateSetByOrder } from "../../domain/models/due-date-set-by-order"
import { OrderId } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { PrintMinutes, PrintPurpose } from "../../domain/models/print-job"
import { QueueEntryId, type QueueEntryRecord, QueuePriority } from "../../domain/models/queue-entry"
import { CalendarDate, Name } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { getQueueEntry } from "./get-queue-entry"

export const AddQueueEntryInput = Schema.Struct({
	plateId: Schema.OptionFromOptionalNullOr(
		PlateId.annotate({ description: "The id of the plate to print, from ListPlates." }),
	),
	label: Schema.OptionFromOptionalNullOr(
		Name.annotate({
			description: "What to print. Required without a plateId, such as for a print outside fab.",
		}),
	),
	minutes: Schema.OptionFromOptionalNullOr(
		PrintMinutes.annotate({
			description: "How long the run takes, in minutes. Defaults to the plate's.",
		}),
	),
	purpose: PrintPurpose.annotate({
		description:
			"Why it is printed. Only stock entries count as covering a shortage when PlanQueue runs.",
	}),
	orderId: Schema.OptionFromOptionalNullOr(
		OrderId.annotate({
			description: "The order the run is for, from ListOrders. The entry is due on its ship date.",
		}),
	),
	dueOn: Schema.OptionFromOptionalNullOr(
		CalendarDate.annotate({
			description: "The day it is needed. Leave it out for an entry with an orderId.",
		}),
	),
	priority: Schema.OptionFromOptionalNullOr(
		QueuePriority.annotate({
			description: "Higher prints first among entries due the same day. Defaults to 0.",
		}),
	),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
}).check(
	Schema.makeFilter(
		(entry: { readonly plateId: Option.Option<unknown>; readonly label: Option.Option<unknown> }) =>
			Option.isSome(entry.plateId) || Option.isSome(entry.label),
		{ expected: "a plateId or a label" },
	),
)
export type AddQueueEntryInput = typeof AddQueueEntryInput.Type

const findPlate = (id: PlateId) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const found = yield* plates.findById(id)

		if (Option.isNone(found)) {
			return yield* new PlateNotFound({ id })
		}

		return found.value
	})

const requireOrder = (id: OrderId) =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const found = yield* orders.findById(id)

		if (Option.isNone(found)) {
			return yield* new OrderNotFound({ id })
		}
	})

export const addQueueEntry = (
	input: AddQueueEntryInput,
): Effect.Effect<
	QueueEntryRecord,
	DbError | PlateNotFound | OrderNotFound | DueDateSetByOrder,
	PlateRepository | OrderRepository | QueueRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository
		const ids = yield* IdGenerator

		if (Option.isSome(input.orderId)) {
			if (Option.isSome(input.dueOn)) {
				return yield* new DueDateSetByOrder({ orderId: input.orderId.value })
			}

			yield* requireOrder(input.orderId.value)
		}

		const plate = yield* Option.match(input.plateId, {
			onNone: () => Effect.succeedNone,
			onSome: (id) => findPlate(id).pipe(Effect.map(Option.some)),
		})
		const id = QueueEntryId.make(yield* ids.nextId())

		yield* queue.insert([
			{
				id,
				plateId: input.plateId,
				label: input.label,
				minutes: Option.orElse(input.minutes, () =>
					Option.flatMap(plate, (found) => found.minutes),
				),
				purpose: input.purpose,
				orderId: input.orderId,
				dueOn: input.dueOn,
				priority: Option.getOrElse(input.priority, () => 0),
				status: "queued",
				notes: input.notes,
			},
		])

		return yield* getQueueEntry(id).pipe(
			Effect.catchTag("QueueEntryNotFound", (cause) => Effect.fail(new DbError({ cause }))),
		)
	}).pipe(Effect.withSpan("addQueueEntry"))
