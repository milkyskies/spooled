import { Context, type Effect, type Option } from "effect"
import type { PlateId } from "../models/plate-id"
import type { PlateVersionId } from "../models/plate-version"
import type { PrintJobId } from "../models/print-job-id"
import type { SlicedFile, SlicedFileId, SlicedFileInfo } from "../models/sliced-file"
import type { DbError } from "./db-error"

export type NewSlicedFile = {
	readonly id: SlicedFileId
	readonly fingerprint: string
	// The fingerprint of the model meshes inside the file. None when no model could be read.
	readonly modelHash: Option.Option<string>
	readonly filename: string
	readonly bytes: Uint8Array
}

export class SlicedFileRepository extends Context.Service<
	SlicedFileRepository,
	{
		// Keeps one copy for each fingerprint, and records that the plate's version was given it at that moment. alreadyStored is true when the copy existed before.
		readonly store: (
			given: { readonly plateId: PlateId; readonly versionId: PlateVersionId },
			file: NewSlicedFile,
			at: Date,
		) => Effect.Effect<{ readonly file: SlicedFileInfo; readonly alreadyStored: boolean }, DbError>
		// Keeps one copy for each fingerprint, given to no plate, and returns the copy that was there before when there was one.
		readonly storeLoose: (file: NewSlicedFile, at: Date) => Effect.Effect<SlicedFileInfo, DbError>
		// The copies a plate was given, the latest first.
		readonly findForPlate: (
			plateId: PlateId,
		) => Effect.Effect<ReadonlyArray<SlicedFileInfo>, DbError>
		// The copy a plate had at a moment, with its bytes: the newest stored at or before it. A print is linked to the same copy.
		readonly findForPlateAt: (
			plateId: PlateId,
			at: Date,
		) => Effect.Effect<Option.Option<SlicedFile>, DbError>
		readonly find: (id: SlicedFileId) => Effect.Effect<Option.Option<SlicedFile>, DbError>
		// The files whose model fingerprint was never worked out.
		readonly findWithoutModelHash: () => Effect.Effect<ReadonlyArray<SlicedFileId>, DbError>
		readonly setModelHash: (id: SlicedFileId, modelHash: string) => Effect.Effect<void, DbError>
		// Links a print to the file it printed, replacing the link to its plate's latest file.
		readonly linkJob: (jobId: PrintJobId, fileId: SlicedFileId) => Effect.Effect<void, DbError>
		readonly findForJob: (
			jobId: PrintJobId,
		) => Effect.Effect<Option.Option<SlicedFileInfo>, DbError>
	}
>()("SlicedFileRepository") {}
