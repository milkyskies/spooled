import { Schema } from "effect"
import { PrintJobId } from "./print-job"

export class PrintJobNotFound extends Schema.TaggedError<PrintJobNotFound>()("PrintJobNotFound", {
	id: PrintJobId,
}) {
	override get message() {
		return `No print job has the id "${this.id}".`
	}
}
