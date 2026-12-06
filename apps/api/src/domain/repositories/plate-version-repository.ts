import { Context, type Effect, type Option } from "effect"
import type { PlateId } from "../models/plate-id"
import type { PlateVersion, PlateVersionId, PlateVersionPicture } from "../models/plate-version"
import type { PrintJobId } from "../models/print-job-id"
import type { DbError } from "./db-error"

export type NewPlateVersion = Pick<
	PlateVersion,
	"id" | "plateId" | "number" | "modelHash" | "commit" | "uncommitted" | "changed"
>

// An absent key keeps the stored value.
export type PlateVersionPatch = Partial<
	Pick<
		PlateVersion,
		| "modelHash"
		| "commit"
		| "uncommitted"
		| "changed"
		| "verdict"
		| "verdictReason"
		| "measurements"
	>
>

export class PlateVersionRepository extends Context.Service<
	PlateVersionRepository,
	{
		// Newest first.
		readonly findByPlate: (plateId: PlateId) => Effect.Effect<ReadonlyArray<PlateVersion>, DbError>
		// Every version of the plates, newest first within a plate.
		readonly findByPlates: (
			plateIds: ReadonlyArray<PlateId>,
		) => Effect.Effect<ReadonlyArray<PlateVersion>, DbError>
		readonly findById: (id: PlateVersionId) => Effect.Effect<Option.Option<PlateVersion>, DbError>
		// The newest version, of any plate, whose model has this fingerprint.
		readonly findByModelHash: (
			modelHash: string,
		) => Effect.Effect<Option.Option<PlateVersion>, DbError>
		// Gives every version that has a slice the model fingerprint of its newest slice, and returns how many versions changed.
		readonly fillModelHashes: () => Effect.Effect<number, DbError>
		readonly insert: (version: NewPlateVersion) => Effect.Effect<void, DbError>
		readonly update: (id: PlateVersionId, patch: PlateVersionPatch) => Effect.Effect<void, DbError>
		// A print belongs to one version, so linking it again moves it.
		readonly linkPrint: (
			printJobId: PrintJobId,
			versionId: PlateVersionId,
		) => Effect.Effect<void, DbError>
		readonly findPicture: (
			id: PlateVersionId,
		) => Effect.Effect<Option.Option<PlateVersionPicture>, DbError>
		// Replaces the picture the version already has.
		readonly putPicture: (picture: PlateVersionPicture) => Effect.Effect<void, DbError>
		// False means the version had no picture.
		readonly removePicture: (id: PlateVersionId) => Effect.Effect<boolean, DbError>
	}
>()("PlateVersionRepository") {}
