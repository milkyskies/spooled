import { createFileRoute } from "@tanstack/react-router"
import { ListingTable } from "@/features/listings/components/listing-table"
import {
	changeSearch,
	type ListingsSearchChange,
	parseListingsSearch,
} from "@/features/listings/listings-search"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/listings/")({
	validateSearch: parseListingsSearch,
	component: ListingsPage,
})

function ListingsPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	const onSearch = (change: ListingsSearchChange) =>
		void navigate({ search: changeSearch(search, change), replace: true, resetScroll: false })

	return (
		<PanelBoundary>
			<ListingTable search={search} onSearch={onSearch} />
		</PanelBoundary>
	)
}
