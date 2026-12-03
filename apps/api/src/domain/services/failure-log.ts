import { Context, type Effect } from "effect"
import type { Failure } from "../models/failure"
import type { FailureRecord, FailureSource } from "../models/failure-record"
import type { DbError } from "../repositories/db-error"

export interface FailureEntry {
	readonly source: FailureSource
	readonly context: Readonly<Record<string, unknown>>
	readonly failure: Failure
}

// Where every failure someone should look at later is written down. Recording never fails what it records; a write that goes wrong is logged instead.
export class FailureLog extends Context.Service<
	FailureLog,
	{
		readonly record: (entry: FailureEntry) => Effect.Effect<void>
		// Newest first.
		readonly latest: (limit: number) => Effect.Effect<ReadonlyArray<FailureRecord>, DbError>
	}
>()("FailureLog") {}
