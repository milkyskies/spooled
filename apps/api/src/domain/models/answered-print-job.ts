import { Schema } from "effect"
import { CorrectedPrintJob } from "./print-job-edit"
import { PrintQuestion } from "./print-question"

// The question after its answer, and the print as the answer left it. The edit is empty when the print already had that result.
export class AnsweredPrintJob extends Schema.Class<AnsweredPrintJob>("AnsweredPrintJob")({
	question: PrintQuestion,
	print: CorrectedPrintJob,
}) {}
