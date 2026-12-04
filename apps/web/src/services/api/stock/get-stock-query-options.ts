import { queryOptions } from "@tanstack/react-query"
import { stockListStock } from "@/services/api/_generated/spooled"
import { stockKeys } from "./stock-keys"

export const getStockQueryOptions = () =>
	queryOptions({
		queryKey: stockKeys.list(),
		queryFn: async () => {
			const body = await stockListStock()

			return new Map(body.map((entry) => [entry.productId, entry.quantity]))
		},
	})
