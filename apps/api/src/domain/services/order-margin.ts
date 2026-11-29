import { DateTime, Option } from "effect"
import { OrderDetail, type OrderItem, type OrderRecord } from "../models/order"
import type { PackagingLine } from "../models/packaging"
import type { PrintJobRecord } from "../models/print-job"
import type { Product } from "../models/product"
import type { Settings } from "../models/settings"
import { netYen } from "./order-net"
import { productCost } from "./product-cost"
import { shipByOf } from "./ship-by"

export type CostBooks = {
	readonly products: ReadonlyArray<Product>
	readonly jobs: ReadonlyArray<PrintJobRecord>
	readonly packaging: ReadonlyArray<PackagingLine>
	readonly settings: Settings
}

// What one item cost to print over the 12 months before the order. None means nothing was printed in them.
const unitCost = (item: OrderItem, orderedAt: Date, books: CostBooks) => {
	const yearBefore = DateTime.toDateUtc(
		DateTime.subtract(DateTime.fromDateUnsafe(orderedAt), { years: 1 }),
	)
	const jobs = books.jobs.filter((job) => job.startedAt >= yearBefore && job.startedAt < orderedAt)

	return Option.fromNullishOr(books.products.find((product) => product.id === item.productId)).pipe(
		Option.flatMap(
			(product) =>
				productCost({
					product,
					designProductIds: new Set(
						books.products
							.filter((sibling) => sibling.designId === product.designId)
							.map((sibling) => sibling.id),
					),
					jobs,
					settings: books.settings,
				}).unitCostYen,
		),
	)
}

const packagingCost = (item: OrderItem, packaging: ReadonlyArray<PackagingLine>): number =>
	packaging
		.filter((line) => line.productId === item.productId)
		.reduce((cost, line) => cost + line.quantity * line.unitCostYen, 0)

const itemRevenue = (item: OrderItem) => item.quantity * item.unitPriceYen

// Splits the net by item revenue in whole yen and puts the rounding remainder on the largest item, so the shares add up to the net exactly.
export const netShares = (items: ReadonlyArray<OrderItem>, net: number): ReadonlyArray<number> => {
	if (items.length === 0) return []

	const revenues = items.map(itemRevenue)
	const total = revenues.reduce((sum, revenue) => sum + revenue, 0)
	const shares = revenues.map((revenue) =>
		Math.round(total === 0 ? net / items.length : (net * revenue) / total),
	)
	const remainder = net - shares.reduce((sum, share) => sum + share, 0)
	const largest = revenues.reduce(
		(best, revenue, index) => (revenue > (revenues[best] ?? 0) ? index : best),
		0,
	)

	return shares.map((share, index) => (index === largest ? share + remainder : share))
}

export const orderDetail = (record: OrderRecord, books: CostBooks): OrderDetail => {
	const net = netYen(record)
	const shares = netShares(record.items, net)
	const itemCosts = record.items.map((item) =>
		unitCost(item, record.orderedAt, books).pipe(
			Option.map((cost) => item.quantity * (cost + packagingCost(item, books.packaging))),
		),
	)

	return new OrderDetail({
		...record,
		items: record.items.map((item, index) => ({
			...item,
			marginYen: Option.map(
				itemCosts[index] ?? Option.none(),
				(cost) => (shares[index] ?? 0) - cost,
			),
		})),
		shipBy: shipByOf(record),
		netYen: net,
		// One item of unknown cost leaves the whole margin unknown, because counting it as free would overstate the margin.
		marginYen: Option.map(Option.all(itemCosts), (costs) =>
			costs.reduce((margin, cost) => margin - cost, net),
		),
	})
}
