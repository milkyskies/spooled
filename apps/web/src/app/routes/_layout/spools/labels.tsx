import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { LabelSheet } from "@/features/spool/components/label-sheet"

export const Route = createFileRoute("/_layout/spools/labels")({
	component: LabelsPage,
})

function LabelsPage() {
	return (
		<PanelBoundary>
			<LabelSheet />
		</PanelBoundary>
	)
}
