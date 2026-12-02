import { createFileRoute, Link } from "@tanstack/react-router"
import { getYear } from "date-fns"
import { StatisticsBoard } from "@/features/prints/components/statistics-board"
import { Panel } from "@/features/shared/components/panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

interface StatisticsSearch {
	readonly year?: number
}

const shownYears = 3

const parseYear = (value: unknown) => {
	const year = Number(value)

	return Number.isInteger(year) && year >= 2000 && year <= 9999 ? year : undefined
}

export const Route = createFileRoute("/_layout/prints/stats")({
	validateSearch: (search: Record<string, unknown>): StatisticsSearch => {
		const year = parseYear(search.year)

		return year === undefined ? {} : { year }
	},
	component: StatisticsPage,
})

const choiceClass =
	"flex min-h-11 items-center rounded-md border border-input px-4 text-sm font-medium hover:border-foreground"
const chosenClass = "border-foreground! bg-selected text-selected-foreground"

function StatisticsPage() {
	const search = Route.useSearch()
	const thisYear = getYear(new Date())
	const years = Array.from({ length: shownYears }, (_, index) => thisYear - index)

	return (
		<Panel title="Print statistics" className="min-w-0 gap-4">
			<nav aria-label="Time" className="flex flex-wrap gap-2">
				<Link
					from={Route.fullPath}
					search={{}}
					className={choiceClass}
					activeOptions={{ includeSearch: true }}
					activeProps={{ className: chosenClass }}
				>
					All time
				</Link>
				{years.map((year) => (
					<Link
						key={year}
						from={Route.fullPath}
						search={{ year }}
						className={choiceClass}
						activeOptions={{ includeSearch: true }}
						activeProps={{ className: chosenClass }}
					>
						{year}
					</Link>
				))}
			</nav>
			<PanelBoundary failure="The statistics could not be loaded.">
				<StatisticsBoard year={search.year} />
			</PanelBoundary>
		</Panel>
	)
}
