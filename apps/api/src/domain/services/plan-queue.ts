import { Option } from "effect"
import type { OrderId, OrderRecord } from "../models/order"
import type { PlateRecord } from "../models/plate"
import type { PlateId } from "../models/plate-id"
import type { Product, ProductId } from "../models/product"
import type { QueueEntryRecord } from "../models/queue-entry"
import type { ProductStock } from "../models/stock"
import type { Sku } from "../models/values"
import { itemsWaiting, type PlateRuns, plateSet, waysOf } from "./plate-set"
import { byDueDate } from "./queue-order"
import { shipByOf } from "./ship-by"

export type PlannedRun = {
	readonly plate: PlateRecord
	readonly orderId: Option.Option<OrderId>
}

export type UnplannedShortage = {
	readonly productSku: Sku
	readonly short: number
}

export type QueuePlan = {
	// Runs for orders come first, the soonest due first.
	readonly runs: ReadonlyArray<PlannedRun>
	// Short products that no plate makes, so nothing could be queued for them.
	readonly unplanned: ReadonlyArray<UnplannedShortage>
}

export type PlanningBooks = {
	readonly products: ReadonlyArray<Pick<Product, "id" | "sku" | "status" | "stockTarget">>
	readonly stock: ReadonlyArray<Pick<ProductStock, "productId" | "quantity">>
	readonly plates: ReadonlyArray<PlateRecord>
	// The successful runs behind each product's plate set.
	readonly runs: ReadonlyMap<ProductId, PlateRuns>
	// Queued and printing entries.
	readonly entries: ReadonlyArray<QueueEntryRecord>
	readonly orders: ReadonlyArray<OrderRecord>
}

type Items = Map<ProductId, number>

type OwedOrder = { readonly orderId: OrderId; readonly items: Items }

// Stock below zero is items owed to buyers. The stock on hand goes to the orders due first, so the owed items belong to the orders due last.
const owedOrders = (
	orders: ReadonlyArray<OrderRecord>,
	stockOf: (id: ProductId) => number,
): ReadonlyArray<OwedOrder> => {
	const lastDueFirst = orders
		.filter((order) => order.status === "paid")
		.toSorted(
			(a, b) =>
				byDueDate(shipByOf(b), shipByOf(a)) || b.orderedAt.getTime() - a.orderedAt.getTime(),
		)
	const unassigned = new Map<ProductId, number>()

	return lastDueFirst
		.map((order) => {
			const items: Items = new Map()

			for (const { productId, quantity } of order.items) {
				const owed = unassigned.get(productId) ?? Math.max(0, -stockOf(productId))
				const taken = Math.min(owed, quantity)

				unassigned.set(productId, owed - taken)

				if (taken > 0) items.set(productId, taken)
			}

			return { orderId: order.id, items }
		})
		.filter((order) => order.items.size > 0)
		.toReversed()
}

type WayOf = (productId: ProductId) => number | undefined

// A product with alternative plates is planned from one way at a time. A way that already has parts printed or queued is finished first, so a run is never wasted. Otherwise the lowest way wins, which is the one the owner listed first.
const chooseWay = (books: PlanningBooks, productId: ProductId): number | undefined => {
	const ways = waysOf(books.plates, productId)
	const runs = books.runs.get(productId) ?? new Map<PlateId, number>()
	const underway = (way: number) =>
		plateSet(books.plates, productId, way).some(
			(plate) =>
				(runs.get(plate.id) ?? 0) > 0 ||
				books.entries.some(
					(entry) => entry.purpose === "stock" && Option.contains(entry.plateId, plate.id),
				),
		)

	return ways.find(underway) ?? ways[0]
}

// How many new runs of one plate cover every product it makes in the chosen way, and which orders they are for.
const planPlate = (
	plate: PlateRecord,
	wayOf: WayOf,
	books: PlanningBooks,
	short: (id: ProductId) => number,
	owed: ReadonlyArray<OwedOrder>,
): ReadonlyArray<PlannedRun> => {
	const outputs = plate.outputs.filter((output) => output.way === wayOf(output.productId))
	const waiting = new Map(
		outputs.map(({ productId, quantity, way }) => [
			productId,
			itemsWaiting({
				plateId: plate.id,
				set: plateSet(books.plates, productId, way),
				quantity,
				runs: books.runs.get(productId) ?? new Map<PlateId, number>(),
			}),
		]),
	)
	// A run queued for personal use or a test is not meant for stock, so it covers no shortage.
	const queued = books.entries.filter(
		(entry) => entry.purpose === "stock" && Option.contains(entry.plateId, plate.id),
	)
	const needed = Math.max(
		0,
		...outputs.map(({ productId, quantity }) =>
			Math.ceil((short(productId) - (waiting.get(productId) ?? 0)) / quantity),
		),
	)
	const fresh = Math.max(0, needed - queued.length)
	const available = new Map(waiting)
	const print = () => {
		for (const { productId, quantity } of outputs) {
			available.set(productId, (available.get(productId) ?? 0) + quantity)
		}
	}
	const planned: Array<PlannedRun> = []

	for (const order of owed) {
		for (const entry of queued) {
			if (Option.contains(entry.orderId, order.orderId)) print()
		}

		for (const { productId } of outputs) {
			const units = order.items.get(productId) ?? 0

			while ((available.get(productId) ?? 0) < units && planned.length < fresh) {
				planned.push({ plate, orderId: Option.some(order.orderId) })
				print()
			}

			available.set(productId, Math.max(0, (available.get(productId) ?? 0) - units))
		}
	}

	const forStock = Array.from({ length: fresh - planned.length }, () => ({
		plate,
		orderId: Option.none(),
	}))

	return [...planned, ...forStock]
}

// Works out the runs to add so that the queue covers every shortage. Planning again with those runs queued adds nothing.
export const planQueue = (books: PlanningBooks): QueuePlan => {
	const quantities = new Map(books.stock.map((row) => [row.productId, row.quantity]))
	const stockOf = (id: ProductId) => quantities.get(id) ?? 0
	const shortages = new Map(
		books.products.map((product) => {
			// A retired product is never restocked, but the items it owes buyers still have to be printed.
			const target =
				product.status === "retired" ? 0 : Option.getOrElse(product.stockTarget, () => 0)

			return [product.id, Math.max(0, target - stockOf(product.id))]
		}),
	)
	const short = (id: ProductId) => shortages.get(id) ?? 0
	const owed = owedOrders(books.orders, stockOf)
	const dueDates = new Map(books.orders.map((order) => [order.id, shipByOf(order)]))
	const dueOf = (run: PlannedRun) =>
		Option.flatMap(run.orderId, (id) => dueDates.get(id) ?? Option.none())

	const chosen = new Map(
		books.products.map((product) => [product.id, chooseWay(books, product.id)]),
	)
	const wayOf: WayOf = (productId) => chosen.get(productId)
	const runs = books.plates
		.flatMap((plate) => planPlate(plate, wayOf, books, short, owed))
		.toSorted(
			(a, b) =>
				Number(Option.isNone(a.orderId)) - Number(Option.isNone(b.orderId)) ||
				byDueDate(dueOf(a), dueOf(b)),
		)
	const unplanned = books.products
		.filter((product) => short(product.id) > 0 && waysOf(books.plates, product.id).length === 0)
		.map((product) => ({ productSku: product.sku, short: short(product.id) }))

	return { runs, unplanned }
}
