import { Schema } from "effect"
import { PictureType } from "./design-picture"
import { PlateId } from "./plate-id"
import { PrintJobId } from "./print-job-id"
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

export class PlateVersion extends Schema.Class<PlateVersion>("PlateVersion")({
	id: PlateVersionId,
	plateId: PlateId,
	number: Schema.Int.annotate({ description: "1 for the first version of the plate." }),
	commit: Schema.OptionFromNullOr(NonBlankText).annotate({
		description: "The commit the plate's files were at when it was sliced. Null when unknown.",
	}),
	uncommitted: Schema.Boolean.annotate({
		description: "True when files were changed but not committed when the plate was sliced.",
	}),
	changed: Schema.OptionFromNullOr(NonBlankText).annotate({
		description: "What changed since the previous version, in one or two sentences.",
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
	hasPicture: Schema.Boolean.annotate({
		description: "True when a preview picture of this version's slice is stored.",
	}),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class BeganPlateVersion extends Schema.Class<BeganPlateVersion>("BeganPlateVersion")({
	version: PlateVersion,
	began: Schema.Boolean.annotate({
		description:
			"True when a new version began. False when the newest version had no print yet, so its slice was replaced.",
	}),
}) {}

export const maxPlateVersionPictureBytes = 2 * 1024 * 1024

export class PlateVersionPicture extends Schema.Class<PlateVersionPicture>("PlateVersionPicture")({
	versionId: PlateVersionId,
	contentType: PictureType,
	bytes: Schema.Uint8Array,
}) {}
