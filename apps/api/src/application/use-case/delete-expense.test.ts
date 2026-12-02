import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { deleteExpense } from "./delete-expense"
import { getCashTotal } from "./get-cash-total"
import { getYearReport } from "./get-year-report"
import { makeExpenseBooksLive, printer, sandpaper } from "./in-memory-expense-books"

describe("deleteExpense", () => {
	it.effect("takes the expense out of the cash total and the year report", () =>
		Effect.gen(function* () {
			yield* deleteExpense({ id: printer.id })

			expect(yield* getCashTotal({})).toMatchObject({ outYen: 500 })
			expect(yield* getYearReport({ year: 2026 })).toMatchObject({
				expensesYen: 500,
				depreciationYen: 0,
				profitYen: -500,
			})
		}).pipe(Effect.provide(makeExpenseBooksLive([printer, sandpaper]))),
	)
})
