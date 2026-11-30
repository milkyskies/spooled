import type { OrderRecord } from "../models/order"

export const total = <A>(items: ReadonlyArray<A>, yen: (item: A) => number): number =>
	items.reduce((sum, item) => sum + yen(item), 0)

export const isSale = (order: Pick<OrderRecord, "status">): boolean =>
	order.status !== "cancelled" && order.status !== "refunded"
