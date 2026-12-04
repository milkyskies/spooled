import { createFileRoute, Link } from "@tanstack/react-router"
import { PrintBoard } from "@/features/prints/components/print-board"
import { RunningRow } from "@/features/prints/components/running-row"
import { type PrintsSearch, parsePrintsSearch } from "@/features/prints/prints-search"
import { Panel } from "@/features/shared/components/panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/prints/")({
	validateSearch: parsePrintsSearch,
	component: PrintsPage,
})

function PrintsPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	const changeSearch = (changed: PrintsSearch) =>
		void navigate({ search: changed, replace: true, resetScroll: false })

	return (
		<Panel title="Prints" className="min-w-0 gap-4">
			<RunningRow />
			<Link
				to="/prints/stats"
				className="flex min-h-11 w-fit items-center text-sm font-medium hover:underline"
			>
				Statistics
			</Link>
			<PanelBoundary failure="The prints could not be loaded.">
				<PrintBoard
					search={search}
					onSearch={changeSearch}
					onOpen={(id) => void navigate({ to: "/prints/$id", params: { id } })}
				/>
			</PanelBoundary>
		</Panel>
	)
}
