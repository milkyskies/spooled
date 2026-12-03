import { Context, type Effect } from "effect"
import type { DriverFailureRecord } from "../models/driver-failure-record"
import type { DbError } from "./db-error"

export class DriverFailureRepository extends Context.Service<
	DriverFailureRepository,
	{
		readonly insert: (record: DriverFailureRecord) => Effect.Effect<void, DbError>
		// Newest first.
		readonly latest: (limit: number) => Effect.Effect<ReadonlyArray<DriverFailureRecord>, DbError>
	}
>()("DriverFailureRepository") {}
