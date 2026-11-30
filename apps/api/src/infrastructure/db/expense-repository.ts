import { and, desc, eq, gte, lt, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Expense, type ExpenseId } from "../../domain/models/expense"
import { DbError } from "../../domain/repositories/db-error"
import {
	type ExpenseFilter,
	type ExpensePatch,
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

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: ExpenseId, patch: ExpensePatch) =>
			expenses.first(
				db
					.update(expenseTable)
					.set({
						spentOn: patch.spentOn,
						category: patch.category,
						description: patch.description,
						vendor: patch.vendor && Option.getOrNull(patch.vendor),
						amountYen: patch.amountYen,
						depreciationYears: patch.depreciationYears && Option.getOrNull(patch.depreciationYears),
						updatedAt: sql`now()`,
					})
					.where(eq(expenseTable.id, id))
					.returning(),
			)

		const remove = (id: ExpenseId) =>
			expenses.first(db.delete(expenseTable).where(eq(expenseTable.id, id)).returning())

		return ExpenseRepository.of({ findAll, insert, update, remove })
	}),
)
