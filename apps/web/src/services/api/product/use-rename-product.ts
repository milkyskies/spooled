import { useMutation, useQueryClient } from "@tanstack/react-query"
import { productsUpdateProduct } from "@/services/api/_generated/spooled"
import { AlreadyTaken } from "@/services/api/already-taken"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

interface RenameProductVariables {
	readonly sku: string
	readonly name?: string
	readonly newSku?: string
}

export const useRenameProduct = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ sku, ...changes }: RenameProductVariables) => {
			const response = await productsUpdateProduct(sku, changes)

			if (response.status === 409) throw new AlreadyTaken()

			if (response.status !== 200) {
				throw new UnexpectedResponse("UpdateProduct", response.status, response.data)
			}
		},
		// Listings, stock, orders and costs all show the SKU, so every cached answer is read again.
		onSuccess: () => queryClient.invalidateQueries(),
	})
}
