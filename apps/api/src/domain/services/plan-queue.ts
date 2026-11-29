import { Option } from "effect"
import type { OrderId, OrderRecord } from "../models/order"
import type { PlateRecord } from "../models/plate"
import type { PlateId } from "../models/plate-id"
import type { Product, ProductId } from "../models/product"
import type { QueueEntryRecord } from "../models/queue-entry"
import type { ProductStock } from "../models/stock"
import type { Sku } from "../models/values"
import { itemsWaiting, type PlateRuns, plateSet } from "./plate-set"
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

// How many new runs of one plate cover every product it makes, and which orders they are for.
const planPlate = (
	plate: PlateRecord,
	books: PlanningBooks,
	short: (id: ProductId) => number,
	owed: ReadonlyArray<OwedOrder>,
): ReadonlyArray<PlannedRun> => {
	const waiting = new Map(
		plate.outputs.map(({ productId, quantity }) => [
			productId,
			itemsWaiting({
				plateId: plate.id,
				set: plateSet(books.plates, productId),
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
		...plate.outputs.map(({ productId, quantity }) =>
			Math.ceil((short(productId) - (waiting.get(productId) ?? 0)) / quantity),
		),
	)
	const fresh = Math.max(0, needed - queued.length)
	const available = new Map(waiting)
	const print = () => {
		for (const { productId, quantity } of plate.outputs) {
			available.set(productId, (available.get(productId) ?? 0) + quantity)
		}
	}
	const planned: Array<PlannedRun> = []

	for (const order of owed) {
		for (const entry of queued) {
			if (Option.contains(entry.orderId, order.orderId)) print()
		}

		for (const { productId } of plate.outputs) {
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
	// A retired product is no longer printed, so neither its target nor the items owed to its buyers call for a run.
	const printed = books.products.filter((product) => product.status !== "retired")
	const quantities = new Map(books.stock.map((row) => [row.productId, row.quantity]))
	const stockOf = (id: ProductId) => quantities.get(id) ?? 0
	const shortages = new Map(
		printed.map((product) => [
			product.id,
			Math.max(0, Option.getOrElse(product.stockTarget, () => 0) - stockOf(product.id)),
		]),
	)
	const short = (id: ProductId) => shortages.get(id) ?? 0
	const owed = owedOrders(books.orders, (id) => (shortages.has(id) ? stockOf(id) : 0))
	const dueDates = new Map(books.orders.map((order) => [order.id, shipByOf(order)]))
	const dueOf = (run: PlannedRun) =>
		Option.flatMap(run.orderId, (id) => dueDates.get(id) ?? Option.none())

	const runs = books.plates
		.flatMap((plate) => planPlate(plate, books, short, owed))
		.toSorted(
			(a, b) =>
				Number(Option.isNone(a.orderId)) - Number(Option.isNone(b.orderId)) ||
				byDueDate(dueOf(a), dueOf(b)),
		)
	const unplanned = printed
		.filter((product) => short(product.id) > 0 && plateSet(books.plates, product.id).length === 0)
		.map((product) => ({ productSku: product.sku, short: short(product.id) }))

	return { runs, unplanned }
}
