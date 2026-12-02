import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { SpoolSheet } from "@/features/spool/components/spool-sheet"

export const Route = createFileRoute("/_layout/spools/$id/")({
	component: SpoolPage,
})

function SpoolPage() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<SpoolSheet id={params.id} />
		</PanelBoundary>
	)
}
