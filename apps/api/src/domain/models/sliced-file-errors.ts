import { Schema } from "effect"
import { SlicedFileId } from "./sliced-file"

export class SlicedFileTooLarge extends Schema.TaggedError<SlicedFileTooLarge>()(
	"SlicedFileTooLarge",
	{ maxBytes: Schema.Int },
) {
	readonly category = "tooLarge"
	readonly retry = "after-fix"
	readonly fix = "Send a smaller sliced file"

	override get message() {
		return `A sliced file can be at most ${this.maxBytes} bytes.`
	}
}

export class UnsupportedSlicedFile extends Schema.TaggedError<UnsupportedSlicedFile>()(
	"UnsupportedSlicedFile",
	{ reason: Schema.String },
) {
	readonly category = "unsupported"
	readonly retry = "after-fix"
	readonly fix = "Export the plate from Bambu Studio as a sliced 3MF"

	override get message() {
		return `The file is not a sliced 3MF: ${this.reason}`
	}
}

export class SlicedFileNotFound extends Schema.TaggedError<SlicedFileNotFound>()(
	"SlicedFileNotFound",
	{ id: SlicedFileId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No sliced file has the id "${this.id}".`
	}
}

export class SlicedFileHasNoModel extends Schema.TaggedError<SlicedFileHasNoModel>()(
	"SlicedFileHasNoModel",
	{ reason: Schema.String },
) {
	readonly category = "unsupported"
	readonly retry = "after-fix"
	readonly fix =
		"Export the sliced plate from Bambu Studio with its model, as a .gcode.3mf, not as plain G-code"

	override get message() {
		return `spooled cannot tell which model the file holds, so it cannot pick its version: ${this.reason}.`
	}
}
