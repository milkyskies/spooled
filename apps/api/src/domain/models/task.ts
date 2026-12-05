import { Schema, SchemaTransformation } from "effect"
import { PlateId } from "./plate-id"
import { Name, Slug } from "./values"

export const TaskId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("TaskId"))
export type TaskId = typeof TaskId.Type

export const TaskWho = Schema.Literals(["owner", "agent"]).annotate({
	description:
		"Who does the task. owner is the person who owns the business: buying, measuring, photographing, printing, deciding. agent is an AI assistant: modelling, writing, recording.",
})
export type TaskWho = typeof TaskWho.Type

export const maxTaskText = 1000

const StoredTaskText = Schema.String.check(
	Schema.isTrimmed(),
	Schema.isMinLength(1),
	Schema.isMaxLength(maxTaskText),
)

// The whitespace around a sent text is dropped instead of refused, so only a text of nothing but whitespace is blank.
export const TaskText = Schema.String.annotate({
	description: "What to do, such as Measure the tank rim. 1 to 1000 characters.",
}).pipe(Schema.decodeTo(StoredTaskText, SchemaTransformation.trim()))

const StoredWaitingFor = Schema.String.check(
	Schema.isTrimmed(),
	Schema.isMinLength(1),
	Schema.isMaxLength(maxTaskText),
)

export const WaitingFor = Schema.String.annotate({
	description:
		"What the task waits for before anyone can do it, such as The splitter arrives or The glue has set. 1 to 1000 characters.",
}).pipe(Schema.decodeTo(StoredWaitingFor, SchemaTransformation.trim()))

// What a design shows of its next step.
export const FirstOpenTask = Schema.Struct({
	id: TaskId,
	text: StoredTaskText,
	who: TaskWho,
})
export type FirstOpenTask = typeof FirstOpenTask.Type

// A plate that waits for a task.
export const WaitingPlate = Schema.Struct({
	id: PlateId,
	name: Name,
	designSlug: Slug,
})
export type WaitingPlate = typeof WaitingPlate.Type

export const NeededBeforePlateIds = Schema.Array(PlateId)
	.annotate({
		description:
			"The plates that must not be printed while the task is open, ids from ListPlates, each once. They may belong to any design.",
	})
	.check(
		Schema.makeFilter((ids: ReadonlyArray<PlateId>) => new Set(ids).size === ids.length, {
			expected: "each plate id listed once",
		}),
	)

export class Task extends Schema.Class<Task>("Task")({
	id: TaskId,
	// Both null for a task of no design.
	designSlug: Schema.OptionFromNullOr(Slug),
	designName: Schema.OptionFromNullOr(Name),
	text: StoredTaskText,
	who: TaskWho,
	// Null while the task is open.
	doneAt: Schema.OptionFromNullOr(Schema.Date),
	waitingFor: Schema.OptionFromNullOr(StoredWaitingFor).annotate({
		description:
			"What the task waits for, such as a delivery or another step. Null when it can be done now. A waiting task stays out of the open list until the wait is cleared.",
	}),
	// Counts from 0 within the design, done tasks included. A removed task leaves a gap.
	position: Schema.Int,
	neededBeforePlates: Schema.Array(WaitingPlate).annotate({
		description:
			"The plates that are not ready to print while the task is open, by design slug and name.",
	}),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
