import { describe, expect, it } from "vitest"
import { Expense, type ExpenseCategory } from "@/models/expense"
import { groupExpenses, totalPaidYen } from "./expense-groups"

const expense = (
	id: string,
	category: ExpenseCategory,
	amountYen: number,
	depreciationYears?: number,
) =>
	new Expense({
		id,
		spentOn: "2026-11-28",
		category,
		description: id,
		vendor: undefined,
		amountYen,
		depreciationYears,
	})

describe("groupExpenses", () => {
	const bought = [
		expense("sandpaper", "supplies", 620),
		expense("printer", "equipment", 135_311, 3),
		expense("tape", "supplies", 300),
		expense("mailers", "shipping_supplies", 1_200),
	]

	it("totals each category at the full amount paid, largest first", () => {
		const groups = groupExpenses(bought)

		expect(groups.map((group) => [group.label, group.paidYen])).toEqual([
			["Equipment", 135_311],
			["Shipping supplies", 1_200],
			["Supplies", 920],
		])
		expect(totalPaidYen(bought)).toBe(137_431)
	})

	it("keeps the purchases of a category in the order they arrived", () => {
		const supplies = groupExpenses(bought).find((group) => group.category === "supplies")

		expect(supplies?.expenses.map((item) => item.id)).toEqual(["sandpaper", "tape"])
	})
})
