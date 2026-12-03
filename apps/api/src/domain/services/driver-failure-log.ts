import { Context, type Effect } from "effect"
import type { DriverFailure } from "../models/driver-failure"
import type { DriverFailureRecord } from "../models/driver-failure-record"
import type { DbError } from "../repositories/db-error"
import type { DriverCommand } from "./printer-control"

// Where every failed driver command is written down. Recording never fails the command it records; a write that goes wrong is logged instead.
export class DriverFailureLog extends Context.Service<
	DriverFailureLog,
	{
		readonly record: (command: DriverCommand, failure: DriverFailure) => Effect.Effect<void>
		// Newest first.
		readonly latest: (limit: number) => Effect.Effect<ReadonlyArray<DriverFailureRecord>, DbError>
	}
>()("DriverFailureLog") {}
