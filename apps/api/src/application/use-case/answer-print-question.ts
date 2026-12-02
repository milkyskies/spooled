import { DateTime, Effect, Option, Schema } from "effect"
import { AnsweredPrintJob } from "../../domain/models/answered-print-job"
import { CorrectedPrintJob } from "../../domain/models/print-job-edit"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { QuestionAnswer } from "../../domain/models/print-question"
import { PrintQuestionAnswered } from "../../domain/models/print-question-answered"
import { PrintQuestionNotFound } from "../../domain/models/print-question-not-found"
import { PrintQuestionRefused } from "../../domain/models/print-question-refused"
import { Moment } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { withCosts } from "../../domain/services/job-cost"
import { getSettings } from "./get-settings"
import { correctPrintJob, type UpdatePrintJobInput } from "./update-print-job"

export const AnswerPrintQuestionChanges = Schema.Struct({
	answer: QuestionAnswer,
	seenUpdatedAt: Moment.annotate({
		description:
			"The updatedAt of the print as the page showed it. A print that changed since is left alone and answers 409 PrintJobChanged, so an answer is never made about a print the caller has not seen.",
	}),
	failureReason: Schema.optionalKey(
		Schema.String.annotate({
			description: "What went wrong, in plain words. Only for a failed answer.",
		}),
	),
	token: Schema.optionalKey(
		Schema.String.annotate({
			description:
				"The token in the link of the print's alert. It proves the answer is for this print, and it only ever gives the first answer. Omit it in the app.",
		}),
	),
	replaces: Schema.optionalKey(
		Moment.annotate({
			description:
				"The answeredAt of the answer this one replaces, as the caller read it. Without it, a print that already has an answer refuses a second one and returns the first.",
		}),
	),
})

export const AnswerPrintQuestionInput = Schema.Struct({
	id: PrintJobId,
	...AnswerPrintQuestionChanges.fields,
})
export type AnswerPrintQuestionInput = typeof AnswerPrintQuestionInput.Type

// What the print's result becomes. A failed answer keeps a result that already says the print did not succeed, because a cancel is not a failure.
const correctionOf = (
	{ id, answer, failureReason, seenUpdatedAt }: AnswerPrintQuestionInput,
	job: { readonly outcome: "success" | "failed" | "cancelled" },
): UpdatePrintJobInput => {
	const base = { id, seenUpdatedAt }

	switch (answer) {
		case "good":
			return { ...base, outcome: "success", failureReason: Option.none() }
		case "failed":
			return {
				...base,
				outcome: job.outcome === "success" ? "failed" : job.outcome,
				failureReason: Option.fromNullishOr(failureReason).pipe(
					Option.map((reason) => reason.trim()),
					Option.filter((reason) => reason !== ""),
				),
			}
		default: {
			const unreachable: never = answer

			return unreachable
		}
	}
}

// Runs inside one transaction, so the answer, the print's result, its stock and its history change together or not at all. The result changes through the same correction as an edit by hand, so grams, spool weights and stock follow that correction's rules and nothing else.
const answerInTransaction = (input: AnswerPrintQuestionInput) =>
	Effect.gen(function* () {
		const questions = yield* PrintQuestionRepository
		const printJobs = yield* PrintJobRepository
		const actor = yield* CurrentActor
		const { id } = input

		const asked = yield* questions.findForUpdate(id)

		if (Option.isNone(asked)) {
			return yield* new PrintQuestionNotFound({ printJobId: id })
		}

		const question = asked.value

		if (input.token !== undefined) {
			const stored = yield* questions.tokenOf(id)

			if (!Option.contains(stored, input.token)) {
				return yield* new PrintQuestionRefused({ printJobId: id })
			}
		}

		// A link only ever gives the first answer, and a replacement must name the answer it replaces.
		const mayReplace =
			input.token === undefined &&
			input.replaces !== undefined &&
			Option.exists(question.answeredAt, (at) => at.getTime() === input.replaces?.getTime())

		if (Option.isSome(question.answeredAt) && !mayReplace) {
			return yield* new PrintQuestionAnswered({ question })
		}

		const job = yield* printJobs.findById(id)

		if (Option.isNone(job)) {
			return yield* new PrintJobNotFound({ id })
		}

		const corrected = yield* correctPrintJob(correctionOf(input, job.value))
		const at = DateTime.toDateUtc(yield* DateTime.now)

		yield* questions.answer(id, { answer: input.answer, by: actor.name, at })

		const answered = yield* questions.find(id)

		if (Option.isNone(answered)) {
			return yield* new DbError({ cause: "the answered question could not be read back" })
		}

		return { job: corrected.job, edit: corrected.edit, question: answered.value }
	})

export const answerPrintQuestion = (input: AnswerPrintQuestionInput) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const { job, edit, question } = yield* transactor.run(answerInTransaction(input))
		const settings = yield* getSettings({})

		return new AnsweredPrintJob({
			question,
			print: new CorrectedPrintJob({ ...withCosts(job, settings), edit }),
		})
	}).pipe(Effect.withSpan("answerPrintQuestion", { attributes: { "print_job.id": input.id } }))
