import { Schema } from "effect"
import { PrintEventId } from "./print-event"

export const ActionId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ActionId"))
export type ActionId = typeof ActionId.Type

// The work an event leads to. Every kind is safe to repeat, because a stopped server runs an action a second time.
export const ActionKind = Schema.Literals(["move_queue_entry"])
export type ActionKind = typeof ActionKind.Type

export const ActionState = Schema.Literals([
	"waiting",
	"running",
	"trying_again",
	"done",
	"gave_up",
	"too_late",
	"cancelled",
])
export type ActionState = typeof ActionState.Type

export class Action extends Schema.Class<Action>("Action")({
	id: ActionId,
	eventId: PrintEventId,
	kind: ActionKind,
	state: ActionState,
	// What the action is for. For move_queue_entry it is the plate name.
	subject: Schema.String,
	// Attempts started, a stopped one included.
	attempts: Schema.Int,
	nextAttemptAt: Schema.OptionFromNullOr(Schema.Date),
	// Why the last attempt failed, in words.
	lastError: Schema.OptionFromNullOr(Schema.String),
	// What a finished action did, in words.
	result: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export type NewAction = Pick<Action, "id" | "kind" | "subject">
