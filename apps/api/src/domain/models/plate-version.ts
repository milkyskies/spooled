import { Schema } from "effect"
import { PictureType } from "./design-picture"
import { PlateId } from "./plate-id"
import { PrintJobId } from "./print-job-id"
import { SlicedFileId } from "./sliced-file"
import { Name, NonBlankText } from "./values"

export const PlateVersionId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("PlateVersionId"),
)
export type PlateVersionId = typeof PlateVersionId.Type

export const Verdict = Schema.Literals(["untested", "works", "works-with-changes", "failed"])
export type Verdict = typeof Verdict.Type

const SizeMm = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100_000 }))

export const Measurement = Schema.Struct({
	name: Name.annotate({ description: 'What was measured, such as "gap between the hooks".' }),
	designedMm: SizeMm.annotate({ description: "The size the model was designed for, in mm." }),
	measuredMm: SizeMm.annotate({ description: "The size measured on the printed part, in mm." }),
	note: Schema.OptionFromOptionalNullOr(
		NonBlankText.annotate({
			description: 'How far to trust it, such as "unreliable, the walls moved".',
		}),
	),
})
export type Measurement = typeof Measurement.Type

export const ModelHash = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/u)).annotate({
	description:
		"spooled's fingerprint of the object meshes inside the plate's sliced file, in lowercase hex. Where a part stands on the plate is left out.",
})

// A distinct sliced file a version was given. Slicing the same model with other settings gives a version another one.
export class VersionSlice extends Schema.Class<VersionSlice>("VersionSlice")({
	fileId: SlicedFileId,
	fingerprint: Schema.String.annotate({
		description: "The hash of the slice's G-code, which names the file.",
	}),
	slicedAt: Schema.Date.annotate({ description: "When the version was last given this file." }),
	settingsOnly: Schema.Boolean.annotate({
		description:
			"True when the version already had another slice, so this one changed only the settings.",
	}),
}) {}

export class PlateVersion extends Schema.Class<PlateVersion>("PlateVersion")({
	id: PlateVersionId,
	plateId: PlateId,
	number: Schema.Int.annotate({ description: "1 for the first version of the plate." }),
	modelHash: Schema.OptionFromNullOr(ModelHash).annotate({
		description:
			"The fingerprint of the model that began the version, which spooled reads from the sliced file. Null for a version that has no file yet.",
	}),
	commit: Schema.OptionFromNullOr(NonBlankText).annotate({
		description: "The fab commit that made the version. Null when unknown.",
	}),
	uncommitted: Schema.Boolean.annotate({
		description: "True when files were changed but not committed when the plate was sliced.",
	}),
	changed: Schema.OptionFromNullOr(NonBlankText).annotate({
		description: "What changed since the previous version: the subject of the commit that made it.",
	}),
	verdict: Verdict.annotate({
		description:
			"The owner's verdict on the version itself. It is separate from the result of a print: a print can succeed and its version still fail.",
	}),
	verdictReason: Schema.OptionFromNullOr(NonBlankText),
	measurements: Schema.Array(Measurement),
	printJobIds: Schema.Array(PrintJobId).annotate({
		description: "The prints of this version, oldest first.",
	}),
	slices: Schema.Array(VersionSlice).annotate({
		description: "The sliced files the version was given, newest first. A start sends the first.",
	}),
	hasPicture: Schema.Boolean.annotate({
		description: "True when a preview picture of this version's slice is stored.",
	}),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export const maxPlateVersionPictureBytes = 2 * 1024 * 1024

export class PlateVersionPicture extends Schema.Class<PlateVersionPicture>("PlateVersionPicture")({
	versionId: PlateVersionId,
	contentType: PictureType,
	bytes: Schema.Uint8Array,
}) {}
