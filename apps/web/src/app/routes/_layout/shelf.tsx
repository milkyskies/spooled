import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { Shelf } from "@/features/shelf/components/shelf"

export const Route = createFileRoute("/_layout/shelf")({
	component: ShelfPage,
})

function ShelfPage() {
	return (
		<PanelBoundary>
			<Shelf />
		</PanelBoundary>
	)
}
