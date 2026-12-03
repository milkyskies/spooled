import { Context, type Effect } from "effect"
import type { FailureRecord } from "../models/failure-record"
import type { DbError } from "./db-error"

export class FailureRepository extends Context.Service<
	FailureRepository,
	{
		readonly insert: (record: FailureRecord) => Effect.Effect<void, DbError>
		// Newest first.
		readonly latest: (limit: number) => Effect.Effect<ReadonlyArray<FailureRecord>, DbError>
	}
>()("FailureRepository") {}
