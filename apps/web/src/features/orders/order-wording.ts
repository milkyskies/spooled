import { differenceInCalendarDays, parseISO } from "date-fns"
import type { StatusGroup } from "@/features/orders/orders-search"
import type { Order, ShipmentMethod } from "@/models/order"
import type { OrderStatus } from "@/models/sold-order"

export const statusLabels: Record<OrderStatus, string> = {
	paid: "Paid, waiting",
	shipped: "Shipped",
	delivered: "Delivered",
	cancelled: "Cancelled",
	refunded: "Refunded",
}

export const statusGroupLabels: Record<StatusGroup, string> = {
	waiting: "Paid and waiting",
	shipped: "Shipped",
	cancelled: "Cancelled",
}

const groupOfStatus: Record<OrderStatus, StatusGroup> = {
	paid: "waiting",
	shipped: "shipped",
	delivered: "shipped",
	cancelled: "cancelled",
	refunded: "cancelled",
}

export const inStatusGroup = (status: OrderStatus, group: StatusGroup) =>
	groupOfStatus[status] === group

export const methodLabels: Record<ShipmentMethod, string> = {
	yu_packet: "Yu-Packet",
	click_post: "Click Post",
	nekopos: "Nekopos",
	yu_pack: "Yu-Pack",
	other: "Other",
}

// Recording a shipment is what moves a paid order to shipped, so shipped is not offered here. Nothing goes back to paid, because a cancelled order has already put its items back on the shelf.
export const nextStatuses = (status: OrderStatus): ReadonlyArray<OrderStatus> => {
	switch (status) {
		case "paid":
			return ["cancelled", "refunded"]
		case "shipped":
			return ["delivered", "refunded"]
		case "delivered":
			return ["refunded"]
		case "cancelled":
		case "refunded":
			return []
		default: {
			const exhaustive: never = status

			return exhaustive
		}
	}
}

export const statusActionLabels: Record<OrderStatus, string> = {
	paid: "Mark paid",
	shipped: "Mark shipped",
	delivered: "Mark delivered",
	cancelled: "Cancel order",
	refunded: "Mark refunded",
}

export type Urgency = "late" | "today" | "soon" | "later" | "none"

export interface ShipByMark {
	readonly urgency: Urgency
	readonly text: string
}

const daysText = (days: number) => (days === 1 ? "1 day" : `${days} days`)

// Only a paid order waits on its ship-by date. A shipped or cancelled order shows the date without a mark.
export const shipByMark = (order: Pick<Order, "status" | "shipBy">, today: string): ShipByMark => {
	if (order.status !== "paid") return { urgency: "none", text: "" }
	if (order.shipBy === undefined) return { urgency: "none", text: "No date" }

	const days = differenceInCalendarDays(parseISO(order.shipBy), parseISO(today))

	if (days < 0) return { urgency: "late", text: `${daysText(-days)} late` }
	if (days === 0) return { urgency: "today", text: "Ship today" }
	if (days === 1) return { urgency: "soon", text: "Tomorrow" }
	if (days <= 3) return { urgency: "soon", text: `In ${daysText(days)}` }

	return { urgency: "later", text: `In ${daysText(days)}` }
}

export const itemsText = (order: Pick<Order, "items">) =>
	order.items.map((item) => `${item.quantity}× ${item.productSku}`).join(", ")

export const urgencyClass: Record<Urgency, string> = {
	late: "font-medium text-late",
	today: "font-medium text-late",
	soon: "font-medium text-foreground",
	later: "text-muted-foreground",
	none: "text-muted-foreground",
}

export const totalPaidYen = (order: Pick<Order, "itemsTotalYen" | "shippingChargedYen">) =>
	order.itemsTotalYen + order.shippingChargedYen
