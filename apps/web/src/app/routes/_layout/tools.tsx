import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { UpkeepSection } from "@/features/upkeep/components/upkeep-section"
import { PrinterParts } from "@/features/workshop/components/printer-parts"
import { Workshop } from "@/features/workshop/components/workshop"

export const Route = createFileRoute("/_layout/tools")({
	component: ToolsPage,
})

function ToolsPage() {
	return (
		<div className="flex flex-col gap-6">
			<PanelBoundary>
				<Workshop />
			</PanelBoundary>
			<PanelBoundary>
				<PrinterParts />
			</PanelBoundary>
			<PanelBoundary failure="The upkeep could not be loaded.">
				<UpkeepSection />
			</PanelBoundary>
		</div>
	)
}
