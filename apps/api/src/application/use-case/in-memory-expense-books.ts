import { Effect, Layer, Option } from "effect"
import { Expense, ExpenseId } from "../../domain/models/expense"
import { CalendarDate, Yen } from "../../domain/models/values"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"

const unused = () => Effect.die("not used")

export const printer = new Expense({
	id: ExpenseId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b80"),
	spentOn: CalendarDate.make("2026-01-15"),
	category: "equipment",
	description: "Printer",
	vendor: Option.some("Bambu Lab"),
	amountYen: Yen.make(120_000),
	depreciationYears: Option.some(3),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

export const sandpaper = new Expense({
	id: ExpenseId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b81"),
	spentOn: CalendarDate.make("2026-03-02"),
	category: "tools",
	description: "Sandpaper",
	vendor: Option.none(),
	amountYen: Yen.make(500),
	depreciationYears: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

// The cash total and the year report read these three repositories, so a use case test can change an expense and then read both.
export const makeExpenseBooksLive = (stored: ReadonlyArray<Expense>) => {
	const rows = new Map(stored.map((expense) => [expense.id, expense]))

	return Layer.mergeAll(
		Layer.succeed(ExpenseRepository, {
			findAll: () => Effect.sync(() => [...rows.values()]),
			insert: unused,
			update: (id, patch) =>
				Effect.sync(() => {
					const updated = Option.fromUndefinedOr(rows.get(id)).pipe(
						Option.map((expense) => new Expense({ ...expense, ...patch })),
					)

					if (Option.isSome(updated)) rows.set(id, updated.value)

					return updated
				}),
			remove: (id) =>
				Effect.sync(() => {
					const removed = Option.fromUndefinedOr(rows.get(id))

					rows.delete(id)

					return removed
				}),
		}),
		Layer.succeed(OrderRepository, {
			findAll: () => Effect.succeed([]),
			findById: unused,
			findByPlatformOrderId: unused,
			findForUpdate: unused,
			insert: unused,
			update: unused,
			insertShipment: unused,
		}),
		Layer.succeed(SpoolRepository, {
			findById: () => Effect.die("not used"),
			findAll: () => Effect.succeed([]),
			findForUpdate: unused,
			insert: unused,
			update: unused,
			changeGrams: unused,
			findChanges: unused,
		}),
	)
}
