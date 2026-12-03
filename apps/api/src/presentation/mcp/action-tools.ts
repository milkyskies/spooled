import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { ListActionsInput, listActions } from "../../application/use-case/list-actions"
import { ListPrintEventsInput, listPrintEvents } from "../../application/use-case/list-print-events"
import { Action } from "../../domain/models/action"
import { Failure } from "../../domain/models/failure"
import { PrintEvent } from "../../domain/models/print-event"
import type { ActionRepository } from "../../domain/repositories/action-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { FailureLog } from "../../domain/services/failure-log"
import { answerTool } from "./tool-failure"

const ListActionsTool = Tool.make("ListActions", {
	description:
		"Read the work the app does after a print starts or ends, the latest first: the kind, the state, how many attempts it took, why the last attempt failed and what it did. Filter by states. An action in gave_up needs the owner, who retries or skips it in the app. An action in too_late ended because its print was no longer on the printer. This tool only reads.",
	parameters: ListActionsInput,
	success: Schema.Struct({ actions: Schema.Array(Action) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const ListPrintEventsTool = Tool.make("ListPrintEvents", {
	description:
		"Read the facts the app saved about one print job, oldest first: that it started and that it ended, with the time of each. The job id comes from ListPrintJobs.",
	parameters: ListPrintEventsInput,
	success: Schema.Struct({ events: Schema.Array(PrintEvent) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const ActionsToolkit = Toolkit.make(ListActionsTool, ListPrintEventsTool)

export const ActionsToolHandlersLive = ActionsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<FailureLog | ActionRepository | PrintJobRepository>()

		return {
			ListActions: (input) =>
				listActions(input).pipe(
					Effect.map((actions) => ({ actions })),
					answerTool(services),
				),
			ListPrintEvents: (input) =>
				listPrintEvents(input).pipe(
					Effect.map((events) => ({ events })),
					answerTool(services),
				),
		}
	}),
)
