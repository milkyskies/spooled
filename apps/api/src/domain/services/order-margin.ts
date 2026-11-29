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

export const orderDetail = (record: OrderRecord, books: CostBooks): OrderDetail => {
	const net = netYen(record)
	// One item of unknown cost leaves the whole margin unknown, because counting it as free would overstate the margin.
	const itemCosts = Option.all(
		record.items.map((item) =>
			unitCost(item, record.orderedAt, books).pipe(
				Option.map((cost) => item.quantity * (cost + packagingCost(item, books.packaging))),
			),
		),
	)

	return new OrderDetail({
		...record,
		shipBy: shipByOf(record),
		netYen: net,
		marginYen: Option.map(itemCosts, (costs) => costs.reduce((margin, cost) => margin - cost, net)),
	})
}
