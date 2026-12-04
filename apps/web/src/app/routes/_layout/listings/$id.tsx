import { createFileRoute } from "@tanstack/react-router"
import { ListingDetail } from "@/features/listings/components/listing-detail"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/listings/$id")({
	component: ListingPage,
})

function ListingPage() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<ListingDetail id={params.id} place="page" />
		</PanelBoundary>
	)
}
