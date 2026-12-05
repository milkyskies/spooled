import { createFileRoute, Link } from "@tanstack/react-router"
import { getYear } from "date-fns"
import { ExpenseTable } from "@/features/money/components/expense-table"
import { Margins } from "@/features/money/components/margins"
import { MoneyFigures } from "@/features/money/components/money-figures"
import {
	changeSearch,
	type MoneySearchChange,
	parseMoneySearch,
} from "@/features/money/money-search"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { cn } from "@/lib/utils"

const shownYears = 4

export const Route = createFileRoute("/_layout/money")({
	validateSearch: parseMoneySearch,
	component: MoneyPage,
})

function MoneyPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()
	const thisYear = getYear(new Date())
	const years = Array.from({ length: shownYears }, (_, index) => thisYear - index)

	const onSearch = (change: MoneySearchChange) =>
		void navigate({ search: changeSearch(search, change), replace: true, resetScroll: false })

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<h1 className="type-large">Money</h1>
				<nav aria-label="Year" className="flex flex-wrap gap-2">
					{years.map((year) => (
						<Link
							key={year}
							from={Route.fullPath}
							search={{ year }}
							aria-current={search.year === year ? "page" : undefined}
							className={cn(
								"flex min-h-9 items-center rounded-md border border-input px-3 text-sm font-medium tabular-nums hover:border-foreground",
								search.year === year && "border-foreground bg-selected text-selected-foreground",
							)}
						>
							{year}
						</Link>
					))}
				</nav>
			</header>
			<PanelBoundary>
				<MoneyFigures year={search.year} />
			</PanelBoundary>
			<PanelBoundary>
				<ExpenseTable search={search} onSearch={onSearch} />
			</PanelBoundary>
			<PanelBoundary>
				<Margins year={search.year} />
			</PanelBoundary>
		</div>
	)
}
