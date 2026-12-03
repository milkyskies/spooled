import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"

export class PrintQuestionRefused extends Schema.TaggedError<PrintQuestionRefused>()(
	"PrintQuestionRefused",
	{ printJobId: PrintJobId },
) {
	readonly category = "forbidden"
	readonly retry = "after-fix"

	override get message() {
		return "This link belongs to another print, so nothing was saved. Open the print in spooled and answer there."
	}
}
