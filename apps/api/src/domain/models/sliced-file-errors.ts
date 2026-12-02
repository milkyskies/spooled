import { Schema } from "effect"
import { SlicedFileId } from "./sliced-file"

export class SlicedFileTooLarge extends Schema.TaggedError<SlicedFileTooLarge>()(
	"SlicedFileTooLarge",
	{ maxBytes: Schema.Int },
) {
	override get message() {
		return `A sliced file can be at most ${this.maxBytes} bytes.`
	}
}

export class UnsupportedSlicedFile extends Schema.TaggedError<UnsupportedSlicedFile>()(
	"UnsupportedSlicedFile",
	{ reason: Schema.String },
) {
	override get message() {
		return `The file is not a sliced 3MF: ${this.reason}`
	}
}

export class SlicedFileNotFound extends Schema.TaggedError<SlicedFileNotFound>()(
	"SlicedFileNotFound",
	{ id: SlicedFileId },
) {
	override get message() {
		return `No sliced file has the id "${this.id}".`
	}
}
