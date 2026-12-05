import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Product } from "@/models/product"
import { productsCreateProduct } from "@/services/api/_generated/spooled"

interface CreateProductVariables {
	readonly designSlug: string
	readonly sku: string
	readonly name: string
	readonly variant: string | undefined
}

export const useCreateProduct = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ variant, ...variables }: CreateProductVariables) =>
			Product.fromApi(await productsCreateProduct({ ...variables, variant: variant ?? null })),
		// Products show in the design's costs, the Products page and stock, so every cached answer is read again.
		onSuccess: () => queryClient.invalidateQueries(),
	})
}
