import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"
import { PrintPhotoId } from "./print-photo"

export class PrintPhotoNotFound extends Schema.TaggedError<PrintPhotoNotFound>()(
	"PrintPhotoNotFound",
	{ printJobId: PrintJobId, photoId: PrintPhotoId },
) {
	override get message() {
		return `The print job "${this.printJobId}" has no photo "${this.photoId}".`
	}
}
