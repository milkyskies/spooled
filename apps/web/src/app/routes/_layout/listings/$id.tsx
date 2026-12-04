import { createFileRoute } from "@tanstack/react-router"
import { ListingPage } from "@/features/listings/components/listing-detail"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/listings/$id")({
	component: ListingRoute,
})

function ListingRoute() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<ListingPage id={params.id} />
		</PanelBoundary>
	)
}
