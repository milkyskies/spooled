import { createFileRoute, Link } from "@tanstack/react-router"
import { getYear } from "date-fns"
import { CashTotalPanel } from "@/features/money/components/cash-total-panel"
import { ExpensePanel } from "@/features/money/components/expense-panel"
import { Margins } from "@/features/money/components/margins"
import { YearReportTable } from "@/features/money/components/year-report-table"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

interface MoneySearch {
	readonly year: number
}

const shownYears = 4

const parseYear = (value: unknown) => {
	const year = Number(value)

	return Number.isInteger(year) && year >= 2000 && year <= 9999 ? year : getYear(new Date())
}

export const Route = createFileRoute("/_layout/money")({
	validateSearch: (search: Record<string, unknown>): MoneySearch => ({
		year: parseYear(search.year),
	}),
	component: MoneyPage,
})

function MoneyPage() {
	const search = Route.useSearch()
	const thisYear = getYear(new Date())
	const years = Array.from({ length: shownYears }, (_, index) => thisYear - index)

	return (
		<div className="flex flex-col gap-8">
			<PanelBoundary>
				<CashTotalPanel />
			</PanelBoundary>
			<nav aria-label="Year" className="flex flex-wrap gap-2">
				{years.map((year) => (
					<Link
						key={year}
						from={Route.fullPath}
						search={{ year }}
						className="flex min-h-11 items-center border-2 border-foreground/20 px-4 font-heading text-lg font-bold tracking-wide hover:border-foreground"
						activeOptions={{ includeSearch: true }}
						activeProps={{ className: "border-foreground! bg-foreground text-background" }}
					>
						{year}
					</Link>
				))}
			</nav>
			<PanelBoundary>
				<Margins year={search.year} />
			</PanelBoundary>
			<PanelBoundary>
				<YearReportTable year={search.year} />
			</PanelBoundary>
			<PanelBoundary>
				<ExpensePanel year={search.year} />
			</PanelBoundary>
		</div>
	)
}
