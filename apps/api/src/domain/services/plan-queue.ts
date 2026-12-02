import { Option } from "effect"
import type { OrderId, OrderRecord } from "../models/order"
import type { PlateRecord } from "../models/plate"
import type { PlateId } from "../models/plate-id"
import type { Product, ProductId } from "../models/product"
import type { QueueEntryRecord } from "../models/queue-entry"
import type { ProductStock } from "../models/stock"
import type { Sku } from "../models/values"
import {
	hasUnfinishedSet,
	itemsWaiting,
	type PlateRuns,
	partsWaiting,
	plateSet,
	waysOf,
} from "./plate-set"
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

// A product with alternative plates is planned from one way at a time. A way with an unfinished set, or with a run queued, is finished first, so a run is never wasted. A way that only ran in the past is not under way. Otherwise the lowest way wins, which is the one the owner listed first.
const chooseWay = (books: PlanningBooks, productId: ProductId): number | undefined => {
	const ways = waysOf(books.plates, productId)
	const runs = books.runs.get(productId) ?? new Map<PlateId, number>()
	const underway = (way: number) => {
		const set = plateSet(books.plates, productId, way)

		return (
			hasUnfinishedSet(set, runs) ||
			set.some((plate) =>
				books.entries.some(
					(entry) => entry.purpose === "stock" && Option.contains(entry.plateId, plate.id),
				),
			)
		)
	}

	return ways.find(underway) ?? ways[0]
}

type Supplied = {
	readonly total: Items
	readonly byOrder: ReadonlyMap<OrderId, Items>
	// The plates still missing from a set the owner started for an order in another way.
	readonly completions: ReadonlyArray<PlannedRun>
}

// Runs queued for an order in a way other than the chosen one are the order's own, so they cover it. A set makes an item only when every plate of it prints, so the plates still missing from a started set are planned, and the set then covers the order as a whole.
const suppliedElsewhere = (books: PlanningBooks, wayOf: WayOf): Supplied => {
	const queuedFor = new Map<OrderId, Map<PlateId, number>>()

	for (const entry of books.entries) {
		if (entry.purpose !== "stock" || Option.isNone(entry.orderId) || Option.isNone(entry.plateId)) {
			continue
		}

		const counts = queuedFor.get(entry.orderId.value) ?? new Map<PlateId, number>()

		counts.set(entry.plateId.value, (counts.get(entry.plateId.value) ?? 0) + 1)
		queuedFor.set(entry.orderId.value, counts)
	}

	const total: Items = new Map()
	const byOrder = new Map<OrderId, Items>()
	const completions: Array<PlannedRun> = []

	for (const [orderId, counts] of queuedFor) {
		const missing = new Map<PlateId, number>()
		const started = books.plates
			.filter((plate) => counts.has(plate.id))
			.flatMap((plate) => plate.outputs.filter((output) => output.way !== wayOf(output.productId)))
		const sets = new Map(started.map((output) => [`${output.productId}/${output.way}`, output]))
		const forOrder: Items = new Map()

		for (const { productId, way, quantity } of sets.values()) {
			const set = plateSet(books.plates, productId, way)
			const runs = books.runs.get(productId) ?? new Map<PlateId, number>()
			// A part that already printed has left the queue, but it still belongs to the started set.
			const partsOf = (plate: PlateRecord) =>
				(counts.get(plate.id) ?? 0) + partsWaiting(plate.id, set, runs)
			const rounds = Math.max(...set.map(partsOf))

			forOrder.set(productId, (forOrder.get(productId) ?? 0) + rounds * quantity)
			total.set(productId, (total.get(productId) ?? 0) + rounds * quantity)

			for (const plate of set) {
				const lacking = rounds - partsOf(plate)

				missing.set(plate.id, Math.max(missing.get(plate.id) ?? 0, lacking))
			}
		}

		byOrder.set(orderId, forOrder)

		for (const plate of books.plates) {
			completions.push(
				...Array.from({ length: missing.get(plate.id) ?? 0 }, () => ({
					plate,
					orderId: Option.some(orderId),
				})),
			)
		}
	}

	return { total, byOrder, completions }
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
	const chosen = new Map(
		books.products.map((product) => [product.id, chooseWay(books, product.id)]),
	)
	const wayOf: WayOf = (productId) => chosen.get(productId)
	const elsewhere = suppliedElsewhere(books, wayOf)
	const short = (id: ProductId) =>
		Math.max(0, (shortages.get(id) ?? 0) - (elsewhere.total.get(id) ?? 0))
	const owed = owedOrders(books.orders, stockOf).map((order) => ({
		orderId: order.orderId,
		items: new Map(
			[...order.items].map(([productId, units]) => [
				productId,
				Math.max(0, units - (elsewhere.byOrder.get(order.orderId)?.get(productId) ?? 0)),
			]),
		),
	}))
	const dueDates = new Map(books.orders.map((order) => [order.id, shipByOf(order)]))
	const dueOf = (run: PlannedRun) =>
		Option.flatMap(run.orderId, (id) => dueDates.get(id) ?? Option.none())

	const runs = [
		...books.plates.flatMap((plate) => planPlate(plate, wayOf, books, short, owed)),
		...elsewhere.completions,
	].toSorted(
		(a, b) =>
			Number(Option.isNone(a.orderId)) - Number(Option.isNone(b.orderId)) ||
			byDueDate(dueOf(a), dueOf(b)),
	)
	const unplanned = books.products
		.filter((product) => short(product.id) > 0 && waysOf(books.plates, product.id).length === 0)
		.map((product) => ({ productSku: product.sku, short: short(product.id) }))

	return { runs, unplanned }
}
