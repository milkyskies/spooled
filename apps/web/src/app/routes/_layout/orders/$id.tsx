import { createFileRoute } from "@tanstack/react-router"
import { OrderPage } from "@/features/orders/components/order-detail"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/orders/$id")({
	component: OrderRoute,
})

function OrderRoute() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<OrderPage id={params.id} />
		</PanelBoundary>
	)
}
