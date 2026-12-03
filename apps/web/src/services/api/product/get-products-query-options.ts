import { queryOptions } from "@tanstack/react-query"
import { Product } from "@/models/product"
import { productsListProducts } from "@/services/api/_generated/spooled"
import { productKeys } from "./product-keys"

export const getProductsQueryOptions = () =>
	queryOptions({
		queryKey: productKeys.list(),
		queryFn: async () => {
			const body = await productsListProducts()

			return body.map(Product.fromApi)
		},
	})
