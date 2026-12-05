import { createFileRoute } from "@tanstack/react-router"
import { OrderTable } from "@/features/orders/components/order-table"
import {
	changeSearch,
	type OrdersSearchChange,
	parseOrdersSearch,
} from "@/features/orders/orders-search"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/orders/")({
	validateSearch: parseOrdersSearch,
	component: OrdersPage,
})

function OrdersPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	const onSearch = (change: OrdersSearchChange) =>
		void navigate({ search: changeSearch(search, change), replace: true, resetScroll: false })

	return (
		<PanelBoundary>
			<OrderTable search={search} onSearch={onSearch} />
		</PanelBoundary>
	)
}
