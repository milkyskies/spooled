import { Effect, Schema } from "effect"
import { type Expense, ExpenseCategory } from "../../domain/models/expense"
import { CalendarDate } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"

export const ListExpensesInput = Schema.Struct({
	category: Schema.optionalKey(ExpenseCategory),
	spentFrom: Schema.optionalKey(CalendarDate),
	spentBefore: Schema.optionalKey(CalendarDate),
})
export type ListExpensesInput = typeof ListExpensesInput.Type

export const listExpenses = (
	input: ListExpensesInput,
): Effect.Effect<ReadonlyArray<Expense>, DbError, ExpenseRepository> =>
	Effect.gen(function* () {
		const expenses = yield* ExpenseRepository

		return yield* expenses.findAll(input)
	}).pipe(Effect.withSpan("listExpenses"))
