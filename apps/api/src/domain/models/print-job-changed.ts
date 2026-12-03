import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"

export class PrintJobChanged extends Schema.TaggedError<PrintJobChanged>()("PrintJobChanged", {
	id: PrintJobId,
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return "This print changed since you opened it, so nothing was saved. Read it again, check the newer values, and send your change with its new updatedAt."
	}
}
