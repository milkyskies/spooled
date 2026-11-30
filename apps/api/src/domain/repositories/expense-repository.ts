import { Context, type Effect, type Option } from "effect"
import type { Expense, ExpenseCategory, ExpenseId } from "../models/expense"
import type { CalendarDate } from "../models/values"
import type { DbError } from "./db-error"

export type NewExpense = Pick<
	Expense,
	"id" | "spentOn" | "category" | "description" | "vendor" | "amountYen" | "depreciationYears"
>

export type ExpensePatch = Partial<
	Pick<
		Expense,
		"spentOn" | "category" | "description" | "vendor" | "amountYen" | "depreciationYears"
	>
>

export type ExpenseFilter = {
	readonly category?: ExpenseCategory
	readonly spentFrom?: CalendarDate
	readonly spentBefore?: CalendarDate
}

export class ExpenseRepository extends Context.Service<
	ExpenseRepository,
	{
		// Newest first.
		readonly findAll: (filter: ExpenseFilter) => Effect.Effect<ReadonlyArray<Expense>, DbError>
		readonly insert: (expense: NewExpense) => Effect.Effect<Expense, DbError>
		// None means no expense has the id.
		readonly update: (
			id: ExpenseId,
			patch: ExpensePatch,
		) => Effect.Effect<Option.Option<Expense>, DbError>
		// Returns the removed expense. None means no expense has the id.
		readonly remove: (id: ExpenseId) => Effect.Effect<Option.Option<Expense>, DbError>
	}
>()("ExpenseRepository") {}
