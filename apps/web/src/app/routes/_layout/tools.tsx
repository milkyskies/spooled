import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { Workshop } from "@/features/workshop/components/workshop"

export const Route = createFileRoute("/_layout/tools")({
	component: ToolsPage,
})

function ToolsPage() {
	return (
		<PanelBoundary>
			<Workshop />
		</PanelBoundary>
	)
}
