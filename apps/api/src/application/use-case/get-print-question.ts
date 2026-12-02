import { Effect, Option, Schema } from "effect"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintQuestionNotFound } from "../../domain/models/print-question-not-found"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"

export const GetPrintQuestionInput = Schema.Struct({ id: PrintJobId })

export const getPrintQuestion = ({ id }: typeof GetPrintQuestionInput.Type) =>
	Effect.gen(function* () {
		const questions = yield* PrintQuestionRepository
		const found = yield* questions.find(id)

		if (Option.isNone(found)) {
			return yield* new PrintQuestionNotFound({ printJobId: id })
		}

		return found.value
	})
