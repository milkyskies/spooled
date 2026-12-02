import { desc, eq, isNull } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { PrintQuestion } from "../../domain/models/print-question"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"
import { rowReaders, wrapDbError } from "./query"
import { printQuestionTable } from "./schema"

const questions = rowReaders(PrintQuestion)

const columns = {
	printJobId: printQuestionTable.printJobId,
	askedAt: printQuestionTable.askedAt,
	answer: printQuestionTable.answer,
	answeredAt: printQuestionTable.answeredAt,
	answeredBy: printQuestionTable.answeredBy,
}

export const PrintQuestionRepositoryLive = Layer.effect(
	PrintQuestionRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const named = (printJobId: PrintJobId) => eq(printQuestionTable.printJobId, printJobId)

		const insert = (printJobId: PrintJobId, token: string) =>
			wrapDbError(
				db.insert(printQuestionTable).values({ printJobId, token }).onConflictDoNothing(),
			).pipe(Effect.asVoid)

		const find = (printJobId: PrintJobId) =>
			questions.first(db.select(columns).from(printQuestionTable).where(named(printJobId)))

		const findForUpdate = (printJobId: PrintJobId) =>
			questions.first(
				db.select(columns).from(printQuestionTable).where(named(printJobId)).for("update"),
			)

		const tokenOf = (printJobId: PrintJobId) =>
			wrapDbError(
				db
					.select({ token: printQuestionTable.token })
					.from(printQuestionTable)
					.where(named(printJobId)),
			).pipe(Effect.map((rows) => Option.fromNullishOr(rows[0]?.token)))

		const findOpen = () =>
			questions.many(
				db
					.select(columns)
					.from(printQuestionTable)
					.where(isNull(printQuestionTable.answeredAt))
					.orderBy(desc(printQuestionTable.askedAt)),
			)

		const answer: PrintQuestionRepository["Service"]["answer"] = (printJobId, given) =>
			wrapDbError(
				db
					.update(printQuestionTable)
					.set({ answer: given.answer, answeredBy: given.by, answeredAt: given.at })
					.where(named(printJobId)),
			).pipe(Effect.asVoid)

		return PrintQuestionRepository.of({ insert, find, findForUpdate, tokenOf, findOpen, answer })
	}),
)
