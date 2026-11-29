import { Context, type Effect } from "effect"
import type { Expense, ExpenseCategory } from "../models/expense"
import type { CalendarDate } from "../models/values"
import type { DbError } from "./db-error"

export type NewExpense = Pick<
	Expense,
	"id" | "spentOn" | "category" | "description" | "vendor" | "amountYen" | "depreciationYears"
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
	}
>()("ExpenseRepository") {}
