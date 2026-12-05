import { type OrdersUpdateOrderBody, ordersUpdateOrder } from "@/services/api/_generated/spooled"
import { useOrderMutation } from "./use-order-mutation"

interface UpdateOrderVariables {
	readonly orderId: string
	readonly change: OrdersUpdateOrderBody
}

export const useUpdateOrder = () =>
	useOrderMutation((variables: UpdateOrderVariables) =>
		ordersUpdateOrder(variables.orderId, variables.change),
	)
