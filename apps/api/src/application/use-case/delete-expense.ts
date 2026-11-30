import { Effect, Option, Schema } from "effect"
import { type Expense, ExpenseId } from "../../domain/models/expense"
import { ExpenseNotFound } from "../../domain/models/expense-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"

export const DeleteExpenseInput = Schema.Struct({ id: ExpenseId })
export type DeleteExpenseInput = typeof DeleteExpenseInput.Type

export const deleteExpense = (
	input: DeleteExpenseInput,
): Effect.Effect<Expense, DbError | ExpenseNotFound, ExpenseRepository> =>
	Effect.gen(function* () {
		const expenses = yield* ExpenseRepository
		const removed = yield* expenses.remove(input.id)

		if (Option.isNone(removed)) {
			return yield* new ExpenseNotFound({ id: input.id })
		}

		return removed.value
	}).pipe(Effect.withSpan("deleteExpense", { attributes: { "expense.id": input.id } }))
