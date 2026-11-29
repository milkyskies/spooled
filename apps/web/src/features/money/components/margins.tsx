import { useSuspenseQueries } from "@tanstack/react-query"
import { MarginTable } from "@/features/money/components/margin-table"
import { marginByPlatform, marginByProduct } from "@/features/money/margins"
import { Panel } from "@/features/shared/components/panel"
import { getOrdersInYearQueryOptions } from "@/services/api/order/get-orders-in-year-query-options"
import { getProductsQueryOptions } from "@/services/api/product/get-products-query-options"

interface MarginsProps {
	year: number
}

export function Margins(props: MarginsProps) {
	const [orders, products] = useSuspenseQueries({
		queries: [getOrdersInYearQueryOptions(props.year), getProductsQueryOptions()],
	})

	const productsBySku = new Map(products.data.map((product) => [product.sku, product]))
	const counted = orders.data.filter((order) => order.counted).length

	return (
		<div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
			<Panel className="min-w-0" title="By platform" aside={`${counted} orders`}>
				<MarginTable
					rows={marginByPlatform(orders.data)}
					keyHeading="Platform"
					label={(key) => key}
				/>
			</Panel>
			<Panel className="min-w-0" title="By product">
				<MarginTable
					rows={marginByProduct(orders.data)}
					keyHeading="Product"
					label={(sku) => productsBySku.get(sku)?.title ?? sku}
				/>
				<p className="text-xs text-muted-foreground">
					An order's margin is shared among its products by what each item sold for.
				</p>
			</Panel>
		</div>
	)
}
