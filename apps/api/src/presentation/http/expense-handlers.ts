import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { deleteExpense } from "../../application/use-case/delete-expense"
import { listExpenses } from "../../application/use-case/list-expenses"
import { recordExpense } from "../../application/use-case/record-expense"
import { updateExpense } from "../../application/use-case/update-expense"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const ExpensesHandlersLive = HttpApiBuilder.group(Api, "expenses", (handlers) =>
	handlers
		.handle("listExpenses", ({ query }) => listExpenses(query).pipe(Effect.mapError(httpFailure)))
		.handle("recordExpense", ({ payload }) =>
			recordExpense(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateExpense", ({ params, payload }) =>
			updateExpense({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("deleteExpense", ({ params }) =>
			deleteExpense(params).pipe(Effect.mapError(httpFailure)),
		),
)
