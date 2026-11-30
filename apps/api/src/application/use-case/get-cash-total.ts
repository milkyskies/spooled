import { Effect } from "effect"
import type { CashTotal } from "../../domain/models/cash-total"
import type { DbError } from "../../domain/repositories/db-error"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { cashTotal } from "../../domain/services/cash-total"

export const getCashTotal = (
	_input: Record<string, never>,
): Effect.Effect<CashTotal, DbError, OrderRepository | SpoolRepository | ExpenseRepository> =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const spools = yield* SpoolRepository
		const expenses = yield* ExpenseRepository

		return cashTotal({
			orders: yield* orders.findAll({}),
			spools: yield* spools.findAll({}),
			expenses: yield* expenses.findAll({}),
		})
	}).pipe(Effect.withSpan("getCashTotal"))
