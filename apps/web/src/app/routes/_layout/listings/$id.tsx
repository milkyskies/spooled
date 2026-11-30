import { createFileRoute } from "@tanstack/react-router"
import { ListingSheet } from "@/features/listings/components/listing-sheet"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/listings/$id")({
	component: ListingPage,
})

function ListingPage() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<ListingSheet id={params.id} />
		</PanelBoundary>
	)
}
