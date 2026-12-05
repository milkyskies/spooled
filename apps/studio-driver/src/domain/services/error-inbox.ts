import { Context, type Effect } from "effect"

// One error a project reports to the error inbox, moss-gateway's POST /errors.
export type ErrorReport = {
	readonly project: string
	readonly eventId: string
	readonly fingerprint?: string
	readonly kind: string
	readonly message: string
	readonly fix?: string
	readonly evidence?: string
	readonly occurredAt?: string
}

// Tells moss about a failure. Reporting never fails: an inbox that is unset or down is the inbox's problem, not the command's.
export class ErrorInbox extends Context.Service<
	ErrorInbox,
	{ readonly report: (report: ErrorReport) => Effect.Effect<void> }
>()("ErrorInbox") {}
