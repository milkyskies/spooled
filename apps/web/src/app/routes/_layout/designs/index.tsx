import { createFileRoute } from "@tanstack/react-router"
import { DesignsList } from "@/features/designs/components/designs-list"
import {
	type DesignsSearchChange,
	parseDesignsSearch,
	withoutUndefined,
} from "@/features/designs/designs-search"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/designs/")({
	validateSearch: parseDesignsSearch,
	component: DesignsPage,
})

function DesignsPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	const changeSearch = (change: DesignsSearchChange) => {
		void navigate({
			search: (previous) => withoutUndefined({ ...previous, ...change }),
			replace: true,
		})
	}

	return (
		<PanelBoundary>
			<DesignsList
				search={search}
				onSearchChange={changeSearch}
				onOpen={(slug) => void navigate({ to: "/designs/$slug", params: { slug } })}
			/>
		</PanelBoundary>
	)
}
