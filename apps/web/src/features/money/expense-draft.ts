import type { Expense, ExpenseCategory } from "@/models/expense"
import type { ExpensesUpdateExpenseBody } from "@/services/api/_generated/spooled"

// What the edit form holds while the owner types, as the text in each box.
export interface ExpenseDraft {
	readonly spentOn: string
	readonly category: ExpenseCategory
	readonly description: string
	readonly vendor: string
	readonly amountYen: string
	readonly depreciationYears: string
}

export const draftOf = (expense: Expense): ExpenseDraft => ({
	spentOn: expense.spentOn,
	category: expense.category,
	description: expense.description,
	vendor: expense.vendor ?? "",
	amountYen: String(expense.amountYen),
	depreciationYears:
		expense.depreciationYears === undefined ? "" : String(expense.depreciationYears),
})

const wholeNumber = (text: string) => {
	const trimmed = text.trim()

	return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/

export const draftProblem = (draft: ExpenseDraft): string | undefined => {
	if (!datePattern.test(draft.spentOn)) return "Choose the day the money was spent."
	if (draft.description.trim() === "") return "Write what was bought."
	if (wholeNumber(draft.amountYen) === undefined) return "Write the amount as whole yen."

	const years = draft.depreciationYears.trim()

	if (years !== "" && !(Number(wholeNumber(years)) >= 1)) {
		return "Write the years as a whole number, or leave it empty."
	}

	return undefined
}

// Only the fields the owner changed go to the API, so a save never rewrites a value they left alone.
export const changesOf = (
	expense: Expense,
	draft: ExpenseDraft,
): ExpensesUpdateExpenseBody | undefined => {
	const description = draft.description.trim()
	const vendor = draft.vendor.trim() === "" ? undefined : draft.vendor.trim()
	const amountYen = wholeNumber(draft.amountYen)
	const depreciationYears = wholeNumber(draft.depreciationYears)

	const change: ExpensesUpdateExpenseBody = {
		...(draft.spentOn !== expense.spentOn && { spentOn: draft.spentOn }),
		...(draft.category !== expense.category && { category: draft.category }),
		...(description !== expense.description && { description }),
		...(vendor !== expense.vendor && { vendor: vendor ?? null }),
		...(amountYen !== undefined && amountYen !== expense.amountYen && { amountYen }),
		...(depreciationYears !== expense.depreciationYears && {
			depreciationYears: depreciationYears ?? null,
		}),
	}

	return Object.keys(change).length === 0 ? undefined : change
}
