import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Order } from "@/models/order"
import type { OrderDetail } from "@/services/api/_generated/spooled"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { stockKeys } from "@/services/api/stock/stock-keys"
import { orderKeys } from "./order-keys"

// Every change answers with the whole order, so the page shows it without waiting for the list. A cancelled order puts its items back on the shelf, so stock and the owed prints are read again.
export const useOrderMutation = <Variables>(
	mutationFn: (variables: Variables) => Promise<OrderDetail>,
) => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn,
		onSuccess: async (detail) => {
			await queryClient.cancelQueries({ queryKey: orderKeys.list() })

			const changed = Order.fromApi(detail)

			queryClient.setQueryData<ReadonlyArray<Order>>(orderKeys.list(), (orders) =>
				orders?.map((order) => (order.id === changed.id ? changed : order)),
			)
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: orderKeys.all })
			void queryClient.invalidateQueries({ queryKey: stockKeys.all })
			void queryClient.invalidateQueries({ queryKey: queueKeys.owed() })
		},
	})
}
