import { Effect } from "effect"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"

// The prints nobody has said how they came out. An assistant may read these, and only a person answers.
export const listOpenPrintQuestions = () =>
	Effect.gen(function* () {
		const questions = yield* PrintQuestionRepository

		return yield* questions.findOpen()
	})
