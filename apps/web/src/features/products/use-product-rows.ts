import { useSuspenseQueries } from "@tanstack/react-query"
import { productRows } from "@/features/products/product-rows"
import { getAllDesignCostsQueryOptions } from "@/services/api/design/get-all-design-costs-query-options"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getProductsQueryOptions } from "@/services/api/product/get-products-query-options"
import { getStockQueryOptions } from "@/services/api/stock/get-stock-query-options"

export const useProductRows = () => {
	const [products, designs, costs, stock] = useSuspenseQueries({
		queries: [
			getProductsQueryOptions(),
			getDesignsQueryOptions(),
			getAllDesignCostsQueryOptions(),
			getStockQueryOptions(),
		],
	})

	return productRows(products.data, designs.data, costs.data, stock.data)
}
