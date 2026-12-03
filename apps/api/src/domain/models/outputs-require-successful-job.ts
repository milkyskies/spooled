import { Schema } from "effect"
import { PrintOutcome } from "./print-job"

export class OutputsRequireSuccessfulJob extends Schema.TaggedError<OutputsRequireSuccessfulJob>()(
	"OutputsRequireSuccessfulJob",
	{ outcome: PrintOutcome },
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `Only a successful print job can have outputs, and this job's outcome is "${this.outcome}". Remove the outputs, or set the outcome to success.`
	}
}
