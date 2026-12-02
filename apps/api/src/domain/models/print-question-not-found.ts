import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"

export class PrintQuestionNotFound extends Schema.TaggedError<PrintQuestionNotFound>()(
	"PrintQuestionNotFound",
	{ printJobId: PrintJobId },
) {
	override get message() {
		return `The print "${this.printJobId}" has no question. Only a print the printer reported is asked about.`
	}
}
