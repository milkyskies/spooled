import type { OrderRecord } from "../models/order"

export const netYen = (
	order: Pick<OrderRecord, "itemsTotalYen" | "shippingChargedYen" | "feeYen" | "shipments">,
): number =>
	order.shipments.reduce(
		(net, shipment) => net - shipment.postageYen,
		order.itemsTotalYen + order.shippingChargedYen - order.feeYen,
	)
