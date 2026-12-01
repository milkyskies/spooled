import { Schema } from "effect"

export class PrintEndsBeforeStart extends Schema.TaggedError<PrintEndsBeforeStart>()(
	"PrintEndsBeforeStart",
	{ startedAt: Schema.Date, finishedAt: Schema.Date },
) {
	override get message() {
		return `The print would end at ${this.finishedAt.toISOString()}, before it started at ${this.startedAt.toISOString()}.`
	}
}
