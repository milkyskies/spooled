import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"

export class PrintJobNotFound extends Schema.TaggedError<PrintJobNotFound>()("PrintJobNotFound", {
	id: PrintJobId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No print job has the id "${this.id}".`
	}
}
