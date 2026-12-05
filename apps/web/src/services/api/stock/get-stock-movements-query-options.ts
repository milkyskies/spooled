import { queryOptions } from "@tanstack/react-query"
import { StockMovement } from "@/models/stock-movement"
import { stockListStockMovements } from "@/services/api/_generated/spooled"
import { stockKeys } from "./stock-keys"

export const getStockMovementsQueryOptions = (sku: string) =>
	queryOptions({
		queryKey: stockKeys.movements(sku),
		queryFn: async () => {
			const body = await stockListStockMovements({ productSku: sku })

			return body
				.map(StockMovement.fromApi)
				.toSorted((first, second) => second.at.getTime() - first.at.getTime())
		},
	})
