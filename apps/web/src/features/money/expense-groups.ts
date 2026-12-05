import { Array as Arr } from "effect"
import type { Expense, ExpenseCategory } from "@/models/expense"

export interface ExpenseGroup {
	readonly category: ExpenseCategory
	readonly label: string
	readonly paidYen: number
	readonly expenses: ReadonlyArray<Expense>
}

export const categoryLabels: Record<ExpenseCategory, string> = {
	equipment: "Equipment",
	tools: "Tools",
	parts: "Parts",
	supplies: "Supplies",
	packaging: "Packaging",
	filament_other: "Other filament costs",
	shipping_supplies: "Shipping supplies",
	fees: "Fees",
	other: "Other",
}

export const totalPaidYen = (expenses: ReadonlyArray<Expense>) =>
	expenses.reduce((total, expense) => total + expense.amountYen, 0)

// The category with the most money paid comes first, and each group keeps the order the expenses arrived in.
export const groupExpenses = (expenses: ReadonlyArray<Expense>): ReadonlyArray<ExpenseGroup> =>
	Object.values(Arr.groupBy(expenses, (expense) => expense.category))
		.map((members) => ({
			category: members[0].category,
			label: categoryLabels[members[0].category],
			paidYen: totalPaidYen(members),
			expenses: members,
		}))
		.toSorted(
			(left, right) => right.paidYen - left.paidYen || left.label.localeCompare(right.label),
		)
