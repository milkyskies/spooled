import { useSuspenseQuery } from "@tanstack/react-query"
import { ExpenseDetail, ExpenseSheet } from "@/features/money/components/expense-detail"
import { categoryLabels, groupExpenses, totalPaidYen } from "@/features/money/expense-groups"
import {
	asCategory,
	expenseCategories,
	filterExpenses,
	hasFilter,
	inMonth,
	type MoneySearch,
	type MoneySearchChange,
	searchOfSort,
	tableSortOf,
} from "@/features/money/money-search"
import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import { EmptyDetailPanel } from "@/features/shared/components/detail-panel"
import { Button } from "@/features/shared/ui/button"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { formatDate, formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Expense } from "@/models/expense"
import { getExpensesInYearQueryOptions } from "@/services/api/expense/get-expenses-in-year-query-options"

interface ExpenseTableProps {
	search: MoneySearch
	onSearch: (change: MoneySearchChange) => void
}

interface ExpenseProps {
	expense: Expense
}

interface FiltersProps {
	search: MoneySearch
	onSearch: (change: MoneySearchChange) => void
}

interface CategoryTotalsProps {
	expenses: ReadonlyArray<Expense>
	search: MoneySearch
	onSearch: (change: MoneySearchChange) => void
}

const monthNames = Array.from({ length: 12 }, (_, index) =>
	new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2026, index, 1)),
)

const clearFilters: MoneySearchChange = { month: undefined, category: undefined }

const spreadWording = (years: number) => `spread over ${years} ${years === 1 ? "year" : "years"}`

function ItemCell(props: ExpenseProps) {
	return (
		<span className="block min-w-0 wrap-break-word">
			<span className="block">{props.expense.description}</span>
			{props.expense.depreciationYears && (
				<span className="block text-xs text-muted-foreground">
					{spreadWording(props.expense.depreciationYears)}
				</span>
			)}
		</span>
	)
}

function PhoneItem(props: ExpenseProps & { onChoose: () => void }) {
	const { expense } = props

	return (
		<button
			type="button"
			className="grid w-full grid-cols-[3.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-1 py-2 text-left text-sm hover:bg-muted"
			onClick={props.onChoose}
		>
			<time dateTime={expense.spentOn} className="whitespace-nowrap">
				{formatDate(expense.spentOn)}
			</time>
			<span className="min-w-0 wrap-break-word">
				<span className="block">{expense.description}</span>
				<span className="block text-xs text-muted-foreground">
					{[categoryLabels[expense.category], expense.vendor].filter(Boolean).join(" · ")}
				</span>
				{expense.depreciationYears && (
					<span className="block text-xs text-muted-foreground">
						{spreadWording(expense.depreciationYears)}
					</span>
				)}
			</span>
			<span className="font-medium whitespace-nowrap tabular-nums">
				{formatYen(expense.amountYen)}
			</span>
		</button>
	)
}

function Filters(props: FiltersProps) {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<NativeSelect
				aria-label="Month"
				size="sm"
				value={props.search.month ?? ""}
				onChange={(event) =>
					props.onSearch({
						month: event.target.value === "" ? undefined : Number(event.target.value),
					})
				}
			>
				<NativeSelectOption value="">Every month</NativeSelectOption>
				{monthNames.map((name, index) => (
					<NativeSelectOption key={name} value={index + 1}>
						{name}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<NativeSelect
				aria-label="Category"
				size="sm"
				value={props.search.category ?? ""}
				onChange={(event) => props.onSearch({ category: asCategory(event.target.value) })}
			>
				<NativeSelectOption value="">Every category</NativeSelectOption>
				{expenseCategories.map((category) => (
					<NativeSelectOption key={category} value={category}>
						{categoryLabels[category]}
					</NativeSelectOption>
				))}
			</NativeSelect>
			{hasFilter(props.search) && (
				<Button variant="ghost" size="sm" onClick={() => props.onSearch(clearFilters)}>
					Clear filters
				</Button>
			)}
		</div>
	)
}

// The money paid in each category, largest first. Choosing one narrows the table to it.
function CategoryTotals(props: CategoryTotalsProps) {
	const groups = groupExpenses(inMonth(props.expenses, props.search.month))

	if (groups.length === 0) return null

	return (
		<ul aria-label="Paid by category" className="flex flex-wrap gap-1.5">
			{groups.map((group) => {
				const chosen = props.search.category === group.category

				return (
					<li key={group.category}>
						<button
							type="button"
							aria-pressed={chosen}
							className={cn(
								"flex items-baseline gap-2 rounded-md border px-2.5 py-1 text-xs whitespace-nowrap hover:border-foreground",
								chosen && "border-foreground bg-selected text-selected-foreground",
							)}
							onClick={() =>
								props.onSearch({
									category: chosen ? undefined : group.category,
									selected: undefined,
								})
							}
						>
							<span>{group.label}</span>
							<span className="font-medium tabular-nums">{formatYen(group.paidYen)}</span>
						</button>
					</li>
				)
			})}
		</ul>
	)
}

export function ExpenseTable(props: ExpenseTableProps) {
	const { search } = props
	const { data: expenses } = useSuspenseQuery(getExpensesInYearQueryOptions(search.year))
	const besideDetail = useListBesideDetail()

	const rows = filterExpenses(expenses, search)
	const selected = expenses.find((expense) => expense.id === search.selected)
	const paid =
		rows.length === expenses.length
			? `${formatYen(totalPaidYen(expenses))} paid`
			: `${formatYen(totalPaidYen(rows))} of ${formatYen(totalPaidYen(expenses))} paid`

	const columns: ReadonlyArray<TableColumn<Expense>> = [
		{
			key: "date",
			header: "Date",
			className: "w-16",
			cell: (expense) => (
				<time dateTime={expense.spentOn} className="whitespace-nowrap">
					{formatDate(expense.spentOn)}
				</time>
			),
			sortValue: (expense) => expense.spentOn,
			firstDirection: "desc",
		},
		{
			key: "item",
			header: "Item",
			cell: (expense) => <ItemCell expense={expense} />,
			sortValue: (expense) => expense.description,
		},
		{
			key: "category",
			header: "Category",
			className: "w-28 @3xl/table:w-40",
			cell: (expense) => categoryLabels[expense.category],
			sortValue: (expense) => categoryLabels[expense.category],
		},
		{
			key: "shop",
			header: "Shop",
			className: "w-28 @3xl/table:w-40",
			cell: (expense) =>
				expense.vendor === undefined ? (
					<span className="text-muted-foreground">–</span>
				) : (
					<span className="block wrap-break-word">{expense.vendor}</span>
				),
			sortValue: (expense) => expense.vendor,
		},
		{
			key: "amount",
			header: "Amount",
			align: "end",
			className: "w-24",
			cell: (expense) => (
				<span className="font-medium whitespace-nowrap">{formatYen(expense.amountYen)}</span>
			),
			sortValue: (expense) => expense.amountYen,
			firstDirection: "desc",
		},
	]

	const choose = (id: string) => props.onSearch({ selected: id })
	const close = () => props.onSearch({ selected: undefined })

	return (
		<div
			className={cn(
				"flex flex-col gap-6",
				besideDetail && "grid grid-cols-[minmax(0,1fr)_clamp(18rem,26%,26rem)] items-start",
			)}
		>
			<section aria-label={`Expenses ${search.year}`} className="flex min-w-0 flex-col gap-3">
				<header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b pb-2">
					<div className="flex items-baseline gap-3">
						<h2 className="type-heading">Expenses {search.year}</h2>
						<p className="text-sm text-muted-foreground tabular-nums">{paid}</p>
					</div>
					<Filters search={search} onSearch={props.onSearch} />
				</header>
				<CategoryTotals expenses={expenses} search={search} onSearch={props.onSearch} />
				<p className="text-xs text-muted-foreground">
					Totals are money paid, so equipment spread over years counts in full. The year report
					counts only each year's share of it, as depreciation.
				</p>
				<DataTable
					label={`Expenses ${search.year}`}
					rows={rows}
					columns={columns}
					rowId={(expense) => expense.id}
					selectedId={search.selected}
					sort={tableSortOf(search)}
					onSortChange={(sort) => props.onSearch(searchOfSort(sort))}
					onSelect={choose}
					onOpen={choose}
					openOnClick={!besideDetail}
					item={(expense) => <PhoneItem expense={expense} onChoose={() => choose(expense.id)} />}
					empty={
						expenses.length === 0 ? (
							"No expenses in this year."
						) : (
							<div className="flex flex-col items-start gap-2">
								<p>No expense matches these filters.</p>
								<Button variant="outline" size="sm" onClick={() => props.onSearch(clearFilters)}>
									Clear filters
								</Button>
							</div>
						)
					}
				/>
			</section>
			{besideDetail && selected === undefined && (
				<EmptyDetailPanel>
					Choose an expense to edit its date, category, shop, amount and years. Up and down move
					between rows.
				</EmptyDetailPanel>
			)}
			{besideDetail && selected !== undefined && (
				<ExpenseDetail key={selected.id} expense={selected} onClose={close} />
			)}
			{!besideDetail && selected !== undefined && (
				<ExpenseSheet key={selected.id} expense={selected} onClose={close} />
			)}
		</div>
	)
}
