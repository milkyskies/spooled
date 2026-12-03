import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { FilamentChecks } from "@/features/shelf/components/filament-checks"
import { Shelf } from "@/features/shelf/components/shelf"
import { SpoolFilePanel } from "@/features/shelf/components/spool-file-panel"
import { StudioPresetsPanel } from "@/features/shelf/components/studio-presets-panel"

export const Route = createFileRoute("/_layout/shelf")({
	component: ShelfPage,
})

function ShelfPage() {
	return (
		<div className="flex flex-col gap-8">
			<PanelBoundary>
				<Shelf />
			</PanelBoundary>
			<PanelBoundary>
				<FilamentChecks />
			</PanelBoundary>
			<PanelBoundary>
				<StudioPresetsPanel />
			</PanelBoundary>
			<PanelBoundary>
				<SpoolFilePanel />
			</PanelBoundary>
		</div>
	)
}
