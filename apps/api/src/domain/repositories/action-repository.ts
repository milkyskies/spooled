import { Context, type Effect, type Option } from "effect"
import type { Action, ActionId, ActionState, NewAction } from "../models/action"
import type { PrintEvent, PrintEventId } from "../models/print-event"
import type { PrinterJobId } from "../models/print-job"
import type { PrintJobId } from "../models/print-job-id"
import type { DbError } from "./db-error"

export type ActionOutcome = {
	readonly state: ActionState
	readonly nextAttemptAt: Option.Option<Date>
	readonly lastError: Option.Option<string>
	readonly result: Option.Option<string>
}

export class ActionRepository extends Context.Service<
	ActionRepository,
	{
		// Writes the event with its actions, or nothing when an event with the same key is already saved. False means it was already saved. Run it in a transaction with the change the event reports.
		readonly saveEvent: (
			event: PrintEvent,
			actions: ReadonlyArray<NewAction>,
		) => Effect.Effect<boolean, DbError>
		// Takes up to limit actions that are due, or whose lock has expired, and locks them for the given seconds. Two servers never take one action. The attempt is counted as it starts.
		readonly claimDue: (
			limit: number,
			lockSeconds: number,
		) => Effect.Effect<ReadonlyArray<Action>, DbError>
		// Ends the attempt of a running action. A cancelled action still takes a success, because the work was done.
		readonly finish: (id: ActionId, outcome: ActionOutcome) => Effect.Effect<void, DbError>
		// The latest first.
		readonly findAll: (filter: {
			readonly states?: ReadonlyArray<ActionState>
		}) => Effect.Effect<ReadonlyArray<Action>, DbError>
		readonly findById: (id: ActionId) => Effect.Effect<Option.Option<Action>, DbError>
		// Sets the action to waiting with no attempts. None means the action was not in the given states.
		readonly reopen: (id: ActionId) => Effect.Effect<Option.Option<Action>, DbError>
		// Sets a waiting, trying again or running action to cancelled. None means it had already ended.
		readonly cancel: (id: ActionId) => Effect.Effect<Option.Option<Action>, DbError>
		// Whether the print the action's event is about is no longer on the printer: its end is saved, or no unended run is left for it.
		readonly printIsOver: (eventId: PrintEventId) => Effect.Effect<boolean, DbError>
		// The oldest first.
		readonly findEvents: (filter: {
			readonly printerJobId?: PrinterJobId
			readonly printJobId?: PrintJobId
		}) => Effect.Effect<ReadonlyArray<PrintEvent>, DbError>
	}
>()("ActionRepository") {}
