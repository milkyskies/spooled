import { Effect, Schema } from "effect"
import {
	DepreciationYears,
	type Expense,
	ExpenseCategory,
	ExpenseId,
} from "../../domain/models/expense"
import { CalendarDate, Name, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"
import { IdGenerator } from "../../domain/services/id-generator"

export const RecordExpenseInput = Schema.Struct({
	spentOn: CalendarDate.annotate({
		description: "The day the money was spent, as YYYY-MM-DD in Japan.",
	}),
	category: ExpenseCategory,
	description: Name.annotate({ description: "What was bought or paid for." }),
	vendor: Schema.OptionFromOptionalNullOr(Name),
	amountYen: Yen.annotate({ description: "The amount paid in yen." }),
	depreciationYears: Schema.OptionFromOptionalNullOr(
		DepreciationYears.annotate({
			description:
				"Set only for equipment costing over 100,000 yen: the years to spread the cost over, month by month from spentOn. Omit to count the whole amount in the year it was spent.",
		}),
	),
})
export type RecordExpenseInput = typeof RecordExpenseInput.Type

export const recordExpense = (
	input: RecordExpenseInput,
): Effect.Effect<Expense, DbError, ExpenseRepository | IdGenerator> =>
	Effect.gen(function* () {
		const expenses = yield* ExpenseRepository
		const ids = yield* IdGenerator
		const id = ExpenseId.make(yield* ids.nextId())

		return yield* expenses.insert({ id, ...input })
	}).pipe(Effect.withSpan("recordExpense", { attributes: { "expense.category": input.category } }))
