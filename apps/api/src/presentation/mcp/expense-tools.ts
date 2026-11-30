import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { DeleteExpenseInput, deleteExpense } from "../../application/use-case/delete-expense"
import { ListExpensesInput, listExpenses } from "../../application/use-case/list-expenses"
import { RecordExpenseInput, recordExpense } from "../../application/use-case/record-expense"
import { UpdateExpenseInput, updateExpense } from "../../application/use-case/update-expense"
import { Expense } from "../../domain/models/expense"
import { ExpenseNotFound } from "../../domain/models/expense-not-found"
import type { ExpenseRepository } from "../../domain/repositories/expense-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const RecordExpenseTool = Tool.make("RecordExpense", {
	description:
		"Record money the business spent: equipment, tools, parts, supplies, packaging, other filament costs, shipping supplies, fees or other. Do not record spool purchases (RecordSpoolPurchase), order fees (RecordOrder, UpdateOrder) or postage (RecordShipment): the year report already counts them. Each call adds an expense, so check ListExpenses before recording one. Use UpdateExpense to correct one.",
	parameters: RecordExpenseInput,
	success: Expense,
})

const UpdateExpenseTool = Tool.make("UpdateExpense", {
	description:
		"Record a correction to one expense, found by its id from ListExpenses: the day spent, category, description, vendor, amount or depreciation years. Only the fields you pass change. The cash total and the year report use the new values.",
	parameters: UpdateExpenseInput,
	success: Expense,
	failure: ExpenseNotFound,
})

const DeleteExpenseTool = Tool.make("DeleteExpense", {
	description:
		"Remove one expense, found by its id from ListExpenses, for good: a duplicate or an entry recorded by mistake. Returns the removed expense. The cash total and the year report stop counting it. Use UpdateExpense to correct an expense that did happen.",
	parameters: DeleteExpenseInput,
	success: Expense,
	failure: ExpenseNotFound,
})

const ListExpensesTool = Tool.make("ListExpenses", {
	description:
		"Read the recorded expenses, newest first. Filter by category or day spent: spentFrom is included and spentBefore is excluded.",
	parameters: ListExpensesInput,
	success: Schema.Struct({ expenses: Schema.Array(Expense) }),
}).annotate(Tool.Readonly, true)

export const ExpensesToolkit = Toolkit.make(
	RecordExpenseTool,
	UpdateExpenseTool,
	DeleteExpenseTool,
	ListExpensesTool,
)

export const ExpensesToolHandlersLive = ExpensesToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<ExpenseRepository | IdGenerator>()

		return {
			RecordExpense: (input) => recordExpense(input).pipe(Effect.provide(services), Effect.orDie),
			UpdateExpense: (input) =>
				updateExpense(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			DeleteExpense: (input) =>
				deleteExpense(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListExpenses: (input) =>
				listExpenses(input).pipe(
					Effect.map((expenses) => ({ expenses })),
					Effect.provide(services),
					Effect.orDie,
				),
		}
	}),
)
