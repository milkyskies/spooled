import { queryOptions } from "@tanstack/react-query"
import { Order } from "@/models/order"
import { ordersListOrders } from "@/services/api/_generated/spooled"
import { orderKeys } from "./order-keys"

export const getOrdersQueryOptions = () =>
	queryOptions({
		queryKey: orderKeys.list(),
		queryFn: async () => {
			const body = await ordersListOrders()

			return body
				.map(Order.fromApi)
				.toSorted((left, right) => right.orderedAt.getTime() - left.orderedAt.getTime())
		},
		refetchInterval: 1000 * 60,
	})
