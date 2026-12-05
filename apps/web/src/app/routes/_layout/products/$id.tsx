import { createFileRoute } from "@tanstack/react-router"
import { ProductPage } from "@/features/products/components/product-detail"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/products/$id")({
	component: ProductRoute,
})

function ProductRoute() {
	const params = Route.useParams()

	return (
		<PanelBoundary>
			<ProductPage id={params.id} />
		</PanelBoundary>
	)
}
