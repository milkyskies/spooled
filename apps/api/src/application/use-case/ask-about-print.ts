import { Effect } from "effect"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"
import { IdGenerator } from "../../domain/services/id-generator"

// Opens the question of a print the printer reported, and returns the token that its alert's link carries. Run it in the transaction that records the print.
export const askAboutPrint = (printJobId: PrintJobId) =>
	Effect.gen(function* () {
		const questions = yield* PrintQuestionRepository
		const ids = yield* IdGenerator
		const token = yield* ids.nextId()

		yield* questions.insert(printJobId, token)

		return yield* questions.tokenOf(printJobId)
	})
