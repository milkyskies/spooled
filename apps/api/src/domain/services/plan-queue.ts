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
	// Items per product that sets started for orders in another way will make, with the plates still missing from them.
	readonly total: Items
	readonly shares: ReadonlyMap<OrderId, Items>
	readonly completions: ReadonlyArray<PlannedRun>
}

// A set of a way other than the chosen one, which the owner started by queueing a plate of it for an order.
type StartedSet = {
	readonly set: ReadonlyArray<PlateRecord>
	readonly quantity: number
	// Parts per plate that are printed and waiting, or queued for an order. No part is counted twice.
	readonly parts: ReadonlyMap<PlateId, number>
}

const startedSets = (
	books: PlanningBooks,
	productId: ProductId,
	chosenWay: number | undefined,
): ReadonlyArray<StartedSet> => {
	const runs = books.runs.get(productId) ?? new Map<PlateId, number>()
	const queuedForOrder = (plate: PlateRecord) =>
		books.entries.filter(
			(entry) =>
				entry.purpose === "stock" &&
				Option.isSome(entry.orderId) &&
				Option.contains(entry.plateId, plate.id),
		).length

	return waysOf(books.plates, productId)
		.filter((way) => way !== chosenWay)
		.flatMap((way) => {
			const set = plateSet(books.plates, productId, way)
			const quantity = wayQuantity(set, productId)

			if (!set.some((plate) => queuedForOrder(plate) > 0) || quantity === undefined) return []

			return [
				{
					set,
					quantity,
					parts: new Map(
						set.map((plate) => [
							plate.id,
							queuedForOrder(plate) + partsWaiting(plate.id, set, runs),
						]),
					),
				},
			]
		})
}

const wayQuantity = (set: ReadonlyArray<PlateRecord>, productId: ProductId): number | undefined =>
	set[0]?.outputs.find((output) => output.productId === productId)?.quantity

type Owing = { readonly orderId: OrderId; readonly units: number }

// The items go to the orders in the order given, which is the soonest due first.
const shareOut = (owing: ReadonlyArray<Owing>, supplied: number): ReadonlyArray<Owing> => {
	let left = supplied

	return owing.map(({ orderId, units }) => {
		const taken = Math.min(units, left)

		left -= taken

		return { orderId, units: taken }
	})
}

// The order that holds the item at this position of the items shared out.
const ownerOfItem = (shares: ReadonlyArray<Owing>, position: number): OrderId | undefined => {
	let before = 0

	for (const share of shares) {
		if (position < before + share.units) return share.orderId

		before += share.units
	}

	return undefined
}

// Sets the owner started for orders in another way are worked out per product over all orders together, so a printed part or a queued run is counted once. A set makes an item only when every plate of it prints, so the plates still missing from the started sets are planned up to what the owed items need. Only then are the items shared out to the orders, the soonest due first.
const suppliedElsewhere = (
	books: PlanningBooks,
	wayOf: WayOf,
	owed: ReadonlyArray<OwedOrder>,
): Supplied => {
	const total: Items = new Map()
	const shares = new Map<OrderId, Items>()
	const completions: Array<PlannedRun> = []

	for (const product of books.products) {
		const owing = owed.flatMap((order) => {
			const units = order.items.get(product.id) ?? 0

			return units > 0 ? [{ orderId: order.orderId, units }] : []
		})
		const sets = startedSets(books, product.id, wayOf(product.id))
		const owedUnits = owing.reduce((sum, order) => sum + order.units, 0)
		const rounded: Array<{
			readonly started: StartedSet
			readonly rounds: number
			readonly offset: number
		}> = []
		let offset = 0

		for (const started of sets) {
			const remaining = owedUnits - offset
			const rounds = Math.max(
				0,
				Math.min(Math.max(...started.parts.values()), Math.ceil(remaining / started.quantity)),
			)

			rounded.push({ started, rounds, offset })
			offset += rounds * started.quantity
		}

		const supplied = Math.min(owedUnits, offset)
		const shared = shareOut(owing, supplied)

		if (supplied > 0) total.set(product.id, supplied)

		for (const { orderId, units } of shared) {
			if (units > 0) shares.set(orderId, new Map(shares.get(orderId)).set(product.id, units))
		}

		for (const { started, rounds, offset } of rounded) {
			for (const plate of started.set) {
				for (let round = (started.parts.get(plate.id) ?? 0) + 1; round <= rounds; round++) {
					completions.push({
						plate,
						orderId: Option.fromNullishOr(
							ownerOfItem(shared, offset + (round - 1) * started.quantity),
						),
					})
				}
			}
		}
	}

	return { total, shares, completions }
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
	const owedAll = owedOrders(books.orders, stockOf)
	const elsewhere = suppliedElsewhere(books, wayOf, owedAll)
	const short = (id: ProductId) =>
		Math.max(0, (shortages.get(id) ?? 0) - (elsewhere.total.get(id) ?? 0))
	const owed = owedAll.map((order) => ({
		orderId: order.orderId,
		items: new Map(
			[...order.items].map(([productId, units]) => [
				productId,
				Math.max(0, units - (elsewhere.shares.get(order.orderId)?.get(productId) ?? 0)),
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
