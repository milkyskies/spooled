import { getYear } from "date-fns"
import type { TableSort } from "@/features/shared/table-sort"
import type { Expense, ExpenseCategory } from "@/models/expense"

export const expenseColumns = ["date", "item", "category", "shop", "amount"] as const

export type ExpenseColumn = (typeof expenseColumns)[number]

export const expenseCategories: ReadonlyArray<ExpenseCategory> = [
	"equipment",
	"tools",
	"parts",
	"supplies",
	"packaging",
	"filament_other",
	"shipping_supplies",
	"fees",
	"other",
]

// What the address of the Money screen holds. A filter left out does not narrow the expenses.
export interface MoneySearch {
	readonly year: number
	readonly selected?: string
	readonly month?: number
	readonly category?: ExpenseCategory
	readonly sort?: ExpenseColumn
	readonly desc?: true
}

export type MoneySearchChange = {
	readonly [Field in keyof MoneySearch]?: MoneySearch[Field] | undefined
}

const asYear = (value: unknown) => {
	const year = Number(value)

	return Number.isInteger(year) && year >= 2000 && year <= 9999 ? year : getYear(new Date())
}

const asMonth = (value: unknown) => {
	const month = Number(value)

	return Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined
}

const asText = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined)

export const asCategory = (value: unknown): ExpenseCategory | undefined =>
	expenseCategories.find((category) => category === value)

const asColumn = (value: unknown): ExpenseColumn | undefined =>
	expenseColumns.find((column) => column === value)

const withoutUndefined = (search: MoneySearchChange & { year: number }): MoneySearch => ({
	year: search.year,
	...(search.selected !== undefined && { selected: search.selected }),
	...(search.month !== undefined && { month: search.month }),
	...(search.category !== undefined && { category: search.category }),
	...(search.sort !== undefined && { sort: search.sort }),
	...(search.sort !== undefined && search.desc !== undefined && { desc: search.desc }),
})

export const parseMoneySearch = (raw: Record<string, unknown>): MoneySearch =>
	withoutUndefined({
		year: asYear(raw.year),
		selected: asText(raw.selected),
		month: asMonth(raw.month),
		category: asCategory(raw.category),
		sort: asColumn(raw.sort),
		desc: raw.desc === true ? true : undefined,
	})

export const changeSearch = (search: MoneySearch, change: MoneySearchChange) =>
	withoutUndefined({ ...search, ...change, year: change.year ?? search.year })

export const tableSortOf = (search: MoneySearch): TableSort | undefined =>
	search.sort && { column: search.sort, direction: search.desc ? "desc" : "asc" }

export const searchOfSort = (sort: TableSort): MoneySearchChange => ({
	sort: asColumn(sort.column),
	desc: sort.direction === "desc" ? true : undefined,
})

export const hasFilter = (search: MoneySearch) =>
	search.month !== undefined || search.category !== undefined

// The day an expense was spent is already a day in Japan, so its month is the month written in it.
const monthOf = (expense: Expense) => Number(expense.spentOn.slice(5, 7))

export const inMonth = (expenses: ReadonlyArray<Expense>, month: number | undefined) =>
	month === undefined ? expenses : expenses.filter((expense) => monthOf(expense) === month)

export const filterExpenses = (expenses: ReadonlyArray<Expense>, search: MoneySearch) =>
	inMonth(expenses, search.month).filter(
		(expense) => search.category === undefined || expense.category === search.category,
	)
