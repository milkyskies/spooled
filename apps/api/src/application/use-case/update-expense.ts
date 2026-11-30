import { Effect, Option, Schema, Struct } from "effect"
import {
	DepreciationYears,
	type Expense,
	ExpenseCategory,
	ExpenseId,
} from "../../domain/models/expense"
import { ExpenseNotFound } from "../../domain/models/expense-not-found"
import { CalendarDate, Name, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"

export const UpdateExpenseChanges = Schema.Struct({
	spentOn: Schema.optionalKey(
		CalendarDate.annotate({
			description: "The day the money was spent, as YYYY-MM-DD in Japan.",
		}),
	),
	category: Schema.optionalKey(ExpenseCategory),
	description: Schema.optionalKey(Name.annotate({ description: "What was bought or paid for." })),
	vendor: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Name.annotate({
				description: "Omit to keep the current vendor. Pass null to clear it.",
			}),
		),
	),
	amountYen: Schema.optionalKey(Yen.annotate({ description: "The amount paid in yen." })),
	depreciationYears: Schema.optionalKey(
		Schema.OptionFromNullOr(
			DepreciationYears.annotate({
				description:
					"The years to spread the cost of equipment over, month by month from spentOn. Omit to keep the current value. Pass null to count the whole amount in the year it was spent.",
			}),
		),
	),
})

export const UpdateExpenseInput = Schema.Struct({
	id: ExpenseId,
	...UpdateExpenseChanges.fields,
})
export type UpdateExpenseInput = typeof UpdateExpenseInput.Type

export const updateExpense = (
	input: UpdateExpenseInput,
): Effect.Effect<Expense, DbError | ExpenseNotFound, ExpenseRepository> =>
	Effect.gen(function* () {
		const expenses = yield* ExpenseRepository
		const updated = yield* expenses.update(input.id, Struct.omit(input, ["id"]))

		if (Option.isNone(updated)) {
			return yield* new ExpenseNotFound({ id: input.id })
		}

		return updated.value
	}).pipe(Effect.withSpan("updateExpense", { attributes: { "expense.id": input.id } }))
