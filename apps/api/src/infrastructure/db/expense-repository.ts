import { and, desc, eq, gte, lt } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Expense } from "../../domain/models/expense"
import { DbError } from "../../domain/repositories/db-error"
import {
	type ExpenseFilter,
	ExpenseRepository,
	type NewExpense,
} from "../../domain/repositories/expense-repository"
import { rowReaders } from "./query"
import { expenseTable } from "./schema"

const expenses = rowReaders(Expense)

export const ExpenseRepositoryLive = Layer.effect(
	ExpenseRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = (filter: ExpenseFilter) =>
			expenses.many(
				db
					.select()
					.from(expenseTable)
					.where(
						and(
							filter.category && eq(expenseTable.category, filter.category),
							filter.spentFrom && gte(expenseTable.spentOn, filter.spentFrom),
							filter.spentBefore && lt(expenseTable.spentOn, filter.spentBefore),
						),
					)
					.orderBy(desc(expenseTable.spentOn), desc(expenseTable.id)),
			)

		const insert = (expense: NewExpense) =>
			Effect.gen(function* () {
				const inserted = yield* expenses.first(
					db
						.insert(expenseTable)
						.values({
							...expense,
							vendor: Option.getOrNull(expense.vendor),
							depreciationYears: Option.getOrNull(expense.depreciationYears),
						})
						.returning(),
				)

				if (Option.isNone(inserted)) {
					return yield* new DbError({ cause: "the insert returned no expense" })
				}

				return inserted.value
			})

		return ExpenseRepository.of({ findAll, insert })
	}),
)
