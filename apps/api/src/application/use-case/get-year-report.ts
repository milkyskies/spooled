import { Effect, Schema } from "effect"
import { Year, type YearReport } from "../../domain/models/year-report"
import type { DbError } from "../../domain/repositories/db-error"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { yearReport } from "../../domain/services/year-report"

export const GetYearReportInput = Schema.Struct({
	year: Year.annotate({ description: "The calendar year in Japan, such as 2026." }),
})
export type GetYearReportInput = typeof GetYearReportInput.Type

export const getYearReport = (
	input: GetYearReportInput,
): Effect.Effect<YearReport, DbError, OrderRepository | SpoolRepository | ExpenseRepository> =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const spools = yield* SpoolRepository
		const expenses = yield* ExpenseRepository

		return yearReport({
			year: input.year,
			orders: yield* orders.findAll({}),
			spools: yield* spools.findAll({}),
			expenses: yield* expenses.findAll({}),
		})
	}).pipe(Effect.withSpan("getYearReport", { attributes: { "report.year": input.year } }))
