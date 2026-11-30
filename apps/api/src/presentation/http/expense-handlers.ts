import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { deleteExpense } from "../../application/use-case/delete-expense"
import { listExpenses } from "../../application/use-case/list-expenses"
import { recordExpense } from "../../application/use-case/record-expense"
import { updateExpense } from "../../application/use-case/update-expense"
import { Api } from "./api"

export const ExpensesHandlersLive = HttpApiBuilder.group(Api, "expenses", (handlers) =>
	handlers
		.handle("listExpenses", ({ query }) => listExpenses(query).pipe(Effect.orDie))
		.handle("recordExpense", ({ payload }) => recordExpense(payload).pipe(Effect.orDie))
		.handle("updateExpense", ({ params, payload }) =>
			updateExpense({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("deleteExpense", ({ params }) =>
			deleteExpense(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
