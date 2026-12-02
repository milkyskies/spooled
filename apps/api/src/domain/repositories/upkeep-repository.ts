import { Context, type Effect, type Option } from "effect"
import type { UpkeepLogEntry, UpkeepLogEntryId, UpkeepTask, UpkeepTaskId } from "../models/upkeep"
import type { DbError } from "./db-error"

export type NewUpkeepTask = Omit<UpkeepTask, "createdAt">

export class UpkeepRepository extends Context.Service<
	UpkeepRepository,
	{
		// Oldest first.
		readonly findTasks: () => Effect.Effect<ReadonlyArray<UpkeepTask>, DbError>
		readonly findTask: (id: UpkeepTaskId) => Effect.Effect<Option.Option<UpkeepTask>, DbError>
		readonly insertTask: (task: NewUpkeepTask) => Effect.Effect<void, DbError>
		// The log entries of the task stay, with no task.
		readonly removeTask: (id: UpkeepTaskId) => Effect.Effect<void, DbError>
		// Newest first.
		readonly findLog: () => Effect.Effect<ReadonlyArray<UpkeepLogEntry>, DbError>
		readonly insertLog: (entry: UpkeepLogEntry) => Effect.Effect<void, DbError>
		// False when no entry has the id.
		readonly removeLog: (id: UpkeepLogEntryId) => Effect.Effect<boolean, DbError>
	}
>()("UpkeepRepository") {}
