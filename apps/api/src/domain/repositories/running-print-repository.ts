import { Context, type Effect, type Option } from "effect"
import type { EndedRun, RunningPrint, RunRecord } from "../models/running-print"
import type { DbError } from "./db-error"

export type NewRunningPrint = Pick<RunningPrint, "run" | "setup" | "startSlots">

export type FailedAttempt = {
	readonly attempts: number
	readonly nextAttemptAt: Option.Option<Date>
	readonly lastError: string
}

// A run is named by the moment it was first seen.
export class RunningPrintRepository extends Context.Service<
	RunningPrintRepository,
	{
		// Oldest run first.
		readonly findAll: () => Effect.Effect<ReadonlyArray<RunningPrint>, DbError>
		// Writes nothing when the run is already stored.
		readonly insert: (print: NewRunningPrint) => Effect.Effect<void, DbError>
		// Writes nothing once the run has ended.
		readonly update: (run: RunRecord) => Effect.Effect<void, DbError>
		// Stores the run with the setup its first layer filled in. Writes nothing once the run has ended.
		readonly saveFirstLayer: (
			print: Pick<NewRunningPrint, "run" | "setup">,
		) => Effect.Effect<void, DbError>
		// Stores the end of a run, adding the run when it was never stored. The first end stored stands.
		readonly saveEnd: (print: NewRunningPrint, ended: EndedRun) => Effect.Effect<void, DbError>
		readonly markQueueStarted: (firstSeenAt: Date) => Effect.Effect<void, DbError>
		readonly recordFailure: (
			firstSeenAt: Date,
			failure: FailedAttempt,
		) => Effect.Effect<void, DbError>
		readonly remove: (firstSeenAt: Date) => Effect.Effect<void, DbError>
	}
>()("RunningPrintRepository") {}
