import { Context, Effect } from "effect"
import type { Failure } from "../models/failure"
import type { FailureRecord, FailureSource } from "../models/failure-record"
import type { DbError } from "../repositories/db-error"

export interface FailureEntry {
	readonly source: FailureSource
	readonly context: Readonly<Record<string, unknown>>
	readonly failure: Failure
}

export interface FailureLogService {
	// Recording never fails what it records; a write that goes wrong is logged instead.
	readonly record: (entry: FailureEntry) => Effect.Effect<void>
	// Newest first.
	readonly latest: (limit: number) => Effect.Effect<ReadonlyArray<FailureRecord>, DbError>
}

// Where every failure someone should look at later is written down. Any code may record one without asking for the log; where no log is provided, as in most tests, the failure goes to the server's output only.
export const FailureLog = Context.Reference<FailureLogService>("FailureLog", {
	defaultValue: () => ({
		record: (entry) => Effect.logError("failure", entry),
		latest: () => Effect.succeed([]),
	}),
})
