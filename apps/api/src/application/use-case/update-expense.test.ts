import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { ExpenseNotFound } from "../../domain/models/expense-not-found"
import { type ExpensePatch, ExpenseRepository } from "../../domain/repositories/expense-repository"
import { getCashTotal } from "./get-cash-total"
import { getYearReport } from "./get-year-report"
import { makeExpenseBooksLive, printer, sandpaper } from "./in-memory-expense-books"
import { UpdateExpenseInput, updateExpense } from "./update-expense"

const makeRecordingLive = (patches: Array<ExpensePatch>) =>
	Layer.succeed(ExpenseRepository, {
		findAll: () => Effect.die("not used"),
		insert: () => Effect.die("not used"),
		update: (_id, patch) =>
			Effect.sync(() => {
				patches.push(patch)

				return Option.none()
			}),
		remove: () => Effect.die("not used"),
	})

const decode = Schema.decodeUnknownEffect(UpdateExpenseInput)

describe("updateExpense", () => {
	it.effect("reports an id that no expense has", () =>
		Effect.gen(function* () {
			const input = yield* decode({ id: sandpaper.id, amountYen: 600 })

			const error = yield* Effect.flip(updateExpense(input))

			expect(error).toStrictEqual(new ExpenseNotFound({ id: sandpaper.id }))
		}).pipe(Effect.provide(makeRecordingLive([]))),
	)

	it.effect("clears the vendor and depreciation on null and leaves them alone when omitted", () => {
		const patches: Array<ExpensePatch> = []

		return Effect.gen(function* () {
			const cleared = yield* decode({ id: printer.id, vendor: null, depreciationYears: null })
			const kept = yield* decode({ id: printer.id, description: "X2D printer" })

			yield* Effect.flip(updateExpense(cleared))
			yield* Effect.flip(updateExpense(kept))

			expect(patches[0]).toStrictEqual({
				vendor: Option.none(),
				depreciationYears: Option.none(),
			})
			expect(patches[1]).toStrictEqual({ description: "X2D printer" })
		}).pipe(Effect.provide(makeRecordingLive(patches)))
	})

	it.effect("changes the cash total and the year report", () =>
		Effect.gen(function* () {
			const input = yield* decode({
				id: printer.id,
				amountYen: 150_000,
				depreciationYears: null,
			})

			yield* updateExpense(input)

			expect(yield* getCashTotal({})).toMatchObject({ outYen: 150_500 })
			expect(yield* getYearReport({ year: 2026 })).toMatchObject({
				expensesYen: 150_500,
				depreciationYen: 0,
				profitYen: -150_500,
			})
		}).pipe(Effect.provide(makeExpenseBooksLive([printer, sandpaper]))),
	)

	it.effect("moves an expense to the year of its new date", () =>
		Effect.gen(function* () {
			const input = yield* decode({ id: sandpaper.id, spentOn: "2027-01-01" })

			yield* updateExpense(input)

			expect(yield* getYearReport({ year: 2026 })).toMatchObject({ expensesYen: 0 })
			expect(yield* getYearReport({ year: 2027 })).toMatchObject({ expensesYen: 500 })
		}).pipe(Effect.provide(makeExpenseBooksLive([sandpaper]))),
	)
})
