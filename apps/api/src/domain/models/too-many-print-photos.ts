import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"

export class TooManyPrintPhotos extends Schema.TaggedError<TooManyPrintPhotos>()(
	"TooManyPrintPhotos",
	{ printJobId: PrintJobId, maxPhotos: Schema.Int },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return `The print job "${this.printJobId}" already has ${this.maxPhotos} photos, which is the most it can hold. Remove one first.`
	}
}
