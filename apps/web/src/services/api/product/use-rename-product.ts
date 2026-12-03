import { useMutation, useQueryClient } from "@tanstack/react-query"
import { productsUpdateProduct } from "@/services/api/_generated/spooled"

interface RenameProductVariables {
	readonly sku: string
	readonly name?: string
	readonly newSku?: string
}

export const useRenameProduct = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ sku, ...changes }: RenameProductVariables) => {
			await productsUpdateProduct(sku, changes)
		},
		// Listings, stock, orders and costs all show the SKU, so every cached answer is read again.
		onSuccess: () => queryClient.invalidateQueries(),
	})
}
