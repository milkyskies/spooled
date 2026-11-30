import { createFileRoute } from "@tanstack/react-router"
import { DesignsBoard } from "@/features/designs/components/designs-board"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/designs/")({
	component: DesignsPage,
})

function DesignsPage() {
	return (
		<PanelBoundary>
			<DesignsBoard />
		</PanelBoundary>
	)
}
