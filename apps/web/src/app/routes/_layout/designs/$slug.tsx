import { createFileRoute } from "@tanstack/react-router"
import { DesignSheet } from "@/features/designs/components/design-sheet"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/designs/$slug")({
	component: DesignPage,
})

function DesignPage() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<DesignSheet slug={params.slug} />
		</PanelBoundary>
	)
}
