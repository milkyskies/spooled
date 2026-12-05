import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { UpkeepSection } from "@/features/upkeep/components/upkeep-section"
import { Tools } from "@/features/workshop/components/tools"

interface ToolsSearch {
	readonly item?: string
}

export const Route = createFileRoute("/_layout/tools")({
	validateSearch: (search: Record<string, unknown>): ToolsSearch =>
		typeof search.item === "string" && search.item !== "" ? { item: search.item } : {},
	component: ToolsPage,
})

function ToolsPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	return (
		<PanelBoundary>
			<Tools
				selectedId={search.item}
				onSelect={(item) => void navigate({ search: { item }, replace: true, resetScroll: false })}
				onShow={(item) => void navigate({ search: { item } })}
				onClose={() => void navigate({ search: {}, replace: true, resetScroll: false })}
			>
				<PanelBoundary failure="The upkeep could not be loaded.">
					<UpkeepSection />
				</PanelBoundary>
			</Tools>
		</PanelBoundary>
	)
}
