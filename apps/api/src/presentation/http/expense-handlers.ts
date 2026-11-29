import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { listExpenses } from "../../application/use-case/list-expenses"
import { recordExpense } from "../../application/use-case/record-expense"
import { Api } from "./api"

export const ExpensesHandlersLive = HttpApiBuilder.group(Api, "expenses", (handlers) =>
	handlers
		.handle("listExpenses", ({ query }) => listExpenses(query).pipe(Effect.orDie))
		.handle("recordExpense", ({ payload }) => recordExpense(payload).pipe(Effect.orDie)),
)
