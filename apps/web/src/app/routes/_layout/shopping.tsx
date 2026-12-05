import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { ShoppingPage } from "@/features/shopping/components/shopping-page"

interface ShoppingSearch {
	readonly item?: string
}

const parseShoppingSearch = (search: Record<string, unknown>): ShoppingSearch =>
	typeof search.item === "string" && search.item !== "" ? { item: search.item } : {}

export const Route = createFileRoute("/_layout/shopping")({
	validateSearch: parseShoppingSearch,
	component: ShoppingRoute,
})

function ShoppingRoute() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	return (
		<PanelBoundary>
			<ShoppingPage
				selected={search.item}
				onSelect={(item) => void navigate({ search: item ? { item } : {}, replace: true })}
			/>
		</PanelBoundary>
	)
}
