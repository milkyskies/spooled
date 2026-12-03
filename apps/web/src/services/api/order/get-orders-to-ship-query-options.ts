import { queryOptions } from "@tanstack/react-query"
import { OrderToShip } from "@/models/order-to-ship"
import { ordersListOrders } from "@/services/api/_generated/spooled"
import { orderKeys } from "./order-keys"

export const getOrdersToShipQueryOptions = () =>
	queryOptions({
		queryKey: orderKeys.toShip(),
		queryFn: async () => {
			const body = await ordersListOrders({ status: "paid" })

			return body
				.map(OrderToShip.fromApi)
				.toSorted((left, right) =>
					(left.shipBy ?? "9999-99-99").localeCompare(right.shipBy ?? "9999-99-99"),
				)
		},
		refetchInterval: 1000 * 60,
	})
