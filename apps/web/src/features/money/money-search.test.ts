import { describe, expect, it } from "vitest"
import { Expense, type ExpenseCategory } from "@/models/expense"
import { changeSearch, filterExpenses, parseMoneySearch } from "./money-search"

const expense = (id: string, spentOn: string, category: ExpenseCategory) =>
	new Expense({
		id,
		spentOn,
		category,
		description: id,
		vendor: undefined,
		amountYen: 100,
		depreciationYears: undefined,
	})

describe("parseMoneySearch", () => {
	it("keeps a month, a category and a sort the screen knows", () => {
		expect(
			parseMoneySearch({ year: 2026, month: 3, category: "tools", sort: "amount", desc: true }),
		).toEqual({ year: 2026, month: 3, category: "tools", sort: "amount", desc: true })
	})

	it("drops a month, a category and a sort the screen does not know", () => {
		expect(parseMoneySearch({ year: 2026, month: 13, category: "food", sort: "colour" })).toEqual({
			year: 2026,
		})
	})

	it("drops the direction when nothing is sorted", () => {
		expect(parseMoneySearch({ year: 2026, desc: true })).toEqual({ year: 2026 })
	})
})

describe("changeSearch", () => {
	it("clears a field changed to undefined and keeps the year", () => {
		expect(changeSearch({ year: 2025, month: 4, category: "fees" }, { month: undefined })).toEqual({
			year: 2025,
			category: "fees",
		})
	})
})

describe("filterExpenses", () => {
	const expenses = [
		expense("glue", "2026-03-02", "supplies"),
		expense("pliers", "2026-03-30", "tools"),
		expense("tape", "2026-11-01", "supplies"),
	]

	it("keeps the expenses of the chosen month and category", () => {
		const kept = filterExpenses(expenses, { year: 2026, month: 3, category: "supplies" })

		expect(kept.map((kept) => kept.id)).toEqual(["glue"])
	})

	it("keeps every expense with no filter", () => {
		expect(filterExpenses(expenses, { year: 2026 })).toHaveLength(3)
	})
})
