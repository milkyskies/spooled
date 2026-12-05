import { createFileRoute } from "@tanstack/react-router"
import { ProductTable } from "@/features/products/components/product-table"
import {
	changeSearch,
	type ProductsSearchChange,
	parseProductsSearch,
} from "@/features/products/products-search"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/products/")({
	validateSearch: parseProductsSearch,
	component: ProductsPage,
})

function ProductsPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	const onSearch = (change: ProductsSearchChange) =>
		void navigate({ search: changeSearch(search, change), replace: true, resetScroll: false })

	return (
		<PanelBoundary>
			<ProductTable search={search} onSearch={onSearch} />
		</PanelBoundary>
	)
}
