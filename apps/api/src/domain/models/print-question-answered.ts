import { Schema } from "effect"
import { PrintQuestion } from "./print-question"

// The first answer stands. A second one is refused with the answer that is already there, and may be sent again as a replacement of exactly that answer.
export class PrintQuestionAnswered extends Schema.TaggedError<PrintQuestionAnswered>()(
	"PrintQuestionAnswered",
	{ question: PrintQuestion },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return "This print was already answered, so nothing was saved. Read the answer, and send yours again with replaces set to its answeredAt to replace it."
	}
}
