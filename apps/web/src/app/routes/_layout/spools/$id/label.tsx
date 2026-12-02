import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { LabelSheet } from "@/features/spool/components/label-sheet"

export const Route = createFileRoute("/_layout/spools/$id/label")({
	component: LabelPage,
})

function LabelPage() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<LabelSheet id={params.id} />
		</PanelBoundary>
	)
}
