import { Context, type Effect, type Option } from "effect"
import type { PlateVersionId } from "../models/plate-version"
import type { CloudFileFailure, RunFile, RunFileFilament } from "../models/run-file"
import type { SlicedFileId } from "../models/sliced-file"
import type { DbError } from "./db-error"

export type FetchedRunFile = {
	readonly slicedFileId: SlicedFileId
	readonly plateVersionId: Option.Option<PlateVersionId>
	readonly filaments: ReadonlyArray<RunFileFilament>
	readonly seconds: Option.Option<number>
}

// A run is named by the moment it was first seen.
export class RunFileRepository extends Context.Service<
	RunFileRepository,
	{
		readonly find: (firstSeenAt: Date) => Effect.Effect<Option.Option<RunFile>, DbError>
		readonly saveFetched: (
			firstSeenAt: Date,
			file: FetchedRunFile,
			at: Date,
		) => Effect.Effect<void, DbError>
		// Counts one more failed attempt.
		readonly saveFailure: (
			firstSeenAt: Date,
			kind: CloudFileFailure,
			at: Date,
		) => Effect.Effect<void, DbError>
	}
>()("RunFileRepository") {}
