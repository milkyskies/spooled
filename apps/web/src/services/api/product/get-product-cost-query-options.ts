import { queryOptions } from "@tanstack/react-query"
import { ProductCostBreakdown } from "@/models/product-cost"
import { productsGetProductCost } from "@/services/api/_generated/spooled"
import { productKeys } from "./product-keys"

export const getProductCostQueryOptions = (sku: string) =>
	queryOptions({
		queryKey: productKeys.cost(sku),
		queryFn: async () => {
			const body = await productsGetProductCost(sku)

			return ProductCostBreakdown.fromApi(body)
		},
	})
