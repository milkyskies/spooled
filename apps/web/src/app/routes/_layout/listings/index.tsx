import { createFileRoute } from "@tanstack/react-router"
import { ListingBoard } from "@/features/listings/components/listing-board"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/listings/")({
	component: ListingsPage,
})

function ListingsPage() {
	return (
		<PanelBoundary>
			<ListingBoard />
		</PanelBoundary>
	)
}
