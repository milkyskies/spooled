import { Schema } from "effect"
import { PlateId } from "./plate-id"

export const SlicedFileId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("SlicedFileId"))
export type SlicedFileId = typeof SlicedFileId.Type

export const maxSlicedFileBytes = 50 * 1024 * 1024

// What is known of a stored copy, without its bytes.
export class SlicedFileInfo extends Schema.Class<SlicedFileInfo>("SlicedFileInfo")({
	id: SlicedFileId,
	filename: Schema.String,
	sizeBytes: Schema.Int,
	// Names the slice, so the same layers in a new wrapper are one copy.
	fingerprint: Schema.String,
	// When the copy was first stored.
	storedAt: Schema.Date,
}) {}

export class SlicedFile extends SlicedFileInfo.extend<SlicedFile>("SlicedFile")({
	bytes: Schema.Uint8Array,
}) {}

export class StoredSlicedFile extends Schema.Class<StoredSlicedFile>("StoredSlicedFile")({
	plateId: PlateId,
	file: SlicedFileInfo,
	alreadyStored: Schema.Boolean.annotate({
		description: "True when the same slice was stored before, for this plate or another.",
	}),
	version: Schema.Int.annotate({ description: "The number of the plate version the file joined." }),
	newVersion: Schema.Boolean.annotate({
		description: "True when the upload named a model other than the newest version's.",
	}),
	settingsOnly: Schema.Boolean.annotate({
		description:
			"True when the file joined a version that already had another slice, so only the settings changed.",
	}),
}) {}
