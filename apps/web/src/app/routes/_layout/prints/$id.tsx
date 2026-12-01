import { createFileRoute } from "@tanstack/react-router"
import { PrintSheet } from "@/features/prints/components/print-sheet"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/prints/$id")({
	component: PrintPage,
})

function PrintPage() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<PrintSheet id={params.id} />
		</PanelBoundary>
	)
}
