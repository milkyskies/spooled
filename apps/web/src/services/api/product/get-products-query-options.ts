import { queryOptions } from "@tanstack/react-query"
import { Product } from "@/models/product"
import { productsListProducts } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { productKeys } from "./product-keys"

export const getProductsQueryOptions = () =>
	queryOptions({
		queryKey: productKeys.list(),
		queryFn: async () => {
			const response = await productsListProducts()

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListProducts", response.status, response.data)
			}

			return response.data.map(Product.fromApi)
		},
	})
