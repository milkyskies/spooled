import {
	type OrdersRecordShipmentBody,
	ordersRecordShipment,
} from "@/services/api/_generated/spooled"
import { useOrderMutation } from "./use-order-mutation"

interface RecordShipmentVariables {
	readonly orderId: string
	readonly shipment: OrdersRecordShipmentBody
}

export const useRecordShipment = () =>
	useOrderMutation((variables: RecordShipmentVariables) =>
		ordersRecordShipment(variables.orderId, variables.shipment),
	)
