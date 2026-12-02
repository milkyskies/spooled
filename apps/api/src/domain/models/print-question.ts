import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"

export const QuestionAnswer = Schema.Literals(["good", "failed"]).annotate({
	description:
		"How a print came out, as the owner saw it. good: everything on the plate is as wanted. failed: something went wrong, and the failure reason says what.",
})
export type QuestionAnswer = typeof QuestionAnswer.Type

// The question asked after a print the printer reported ends. It is open until somebody answers it.
export class PrintQuestion extends Schema.Class<PrintQuestion>("PrintQuestion")({
	printJobId: PrintJobId,
	askedAt: Schema.Date,
	answer: Schema.OptionFromNullOr(QuestionAnswer),
	answeredAt: Schema.OptionFromNullOr(Schema.Date),
	// The name of the API key that gave the answer.
	answeredBy: Schema.OptionFromNullOr(Schema.String),
}) {}
