import { queryOptions } from "@tanstack/react-query"
import { SoldOrder } from "@/models/sold-order"
import { ordersListOrders } from "@/services/api/_generated/spooled"
import { orderKeys } from "./order-keys"

// The business books in Japan time, so a year runs from midnight on 1 January JST.
const startOfYearJst = (year: number) => `${year}-01-01T00:00:00+09:00`

export const getOrdersInYearQueryOptions = (year: number) =>
	queryOptions({
		queryKey: orderKeys.year(year),
		queryFn: async () => {
			const response = await ordersListOrders({
				orderedFrom: startOfYearJst(year),
				orderedBefore: startOfYearJst(year + 1),
			})

			return response.data.map(SoldOrder.fromApi)
		},
	})
