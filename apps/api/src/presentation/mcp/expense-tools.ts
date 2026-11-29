import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { ListExpensesInput, listExpenses } from "../../application/use-case/list-expenses"
import { RecordExpenseInput, recordExpense } from "../../application/use-case/record-expense"
import { Expense } from "../../domain/models/expense"
import type { ExpenseRepository } from "../../domain/repositories/expense-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const RecordExpenseTool = Tool.make("RecordExpense", {
	description:
		"Record money the business spent: equipment, tools, packaging, other filament costs, shipping supplies, fees or other. Do not record spool purchases (RecordSpoolPurchase), order fees (RecordOrder, UpdateOrder) or postage (RecordShipment): the year report already counts them. Each call adds an expense, so check ListExpenses before recording one.",
	parameters: RecordExpenseInput,
	success: Expense,
})

const ListExpensesTool = Tool.make("ListExpenses", {
	description:
		"Read the recorded expenses, newest first. Filter by category or day spent: spentFrom is included and spentBefore is excluded.",
	parameters: ListExpensesInput,
	success: Schema.Struct({ expenses: Schema.Array(Expense) }),
}).annotate(Tool.Readonly, true)

export const ExpensesToolkit = Toolkit.make(RecordExpenseTool, ListExpensesTool)

export const ExpensesToolHandlersLive = ExpensesToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<ExpenseRepository | IdGenerator>()

		return {
			RecordExpense: (input) => recordExpense(input).pipe(Effect.provide(services), Effect.orDie),
			ListExpenses: (input) =>
				listExpenses(input).pipe(
					Effect.map((expenses) => ({ expenses })),
					Effect.provide(services),
					Effect.orDie,
				),
		}
	}),
)
