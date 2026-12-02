import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { OrderId, OrderRecord, PlatformOrderId } from "../models/order"
import { PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import { PlatformId } from "../models/platform"
import type { PrintPurpose } from "../models/print-job"
import { ProductId, type ProductStatus } from "../models/product"
import { QueueEntryId, QueueEntryRecord } from "../models/queue-entry"
import { CalendarDate, Sku, Slug, Yen } from "../models/values"
import { type PlannedRun, type PlanningBooks, planQueue } from "./plan-queue"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const hotelId = ProductId.make(uuid("a1"))
const hotelSku = Sku.make("HOTEL")

const plate = (suffix: string, name: string, quantity = 1, way = 1) =>
	new PlateRecord({
		id: PlateId.make(uuid(suffix)),
		designId: DesignId.make(uuid("b1")),
		designSlug: Slug.make("hotel"),
		name,
		minutes: Option.none(),
		notes: Option.none(),
		outputs: [{ productId: hotelId, productSku: hotelSku, quantity, way }],
		filaments: [],
		slice: Option.none(),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const paidOrder = (suffix: string, shipBy: string, quantity = 1) =>
	new OrderRecord({
		id: OrderId.make(uuid(suffix)),
		platformId: PlatformId.make(uuid("c1")),
		platformKey: "minne",
		platformOrderId: PlatformOrderId.make(suffix),
		orderedAt: new Date("2026-11-20T00:00:00Z"),
		status: "paid",
		itemsTotalYen: Yen.make(500),
		shippingChargedYen: Yen.make(0),
		feeYen: Yen.make(0),
		feeSource: "rule",
		shipBy: Option.some(CalendarDate.make(shipBy)),
		notes: Option.none(),
		items: [
			{
				productId: hotelId,
				productSku: hotelSku,
				listingId: Option.none(),
				quantity,
				unitPriceYen: Yen.make(500),
				shipWithinDays: Option.none(),
			},
		],
		shipments: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const entry = (run: PlannedRun, index: number, purpose: PrintPurpose = "stock") =>
	new QueueEntryRecord({
		id: QueueEntryId.make(uuid(`e${index.toString(16)}`)),
		plateId: Option.some(run.plate.id),
		plateName: Option.some(run.plate.name),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		designSlug: Option.some(run.plate.designSlug),
		label: Option.none(),
		minutes: run.plate.minutes,
		purpose,
		orderId: run.orderId,
		dueOn: Option.none(),
		priority: 0,
		status: "queued",
		printJobId: Option.none(),
		printAnyway: false,
		plateWashed: false,
		rightPlateOn: false,
		levelingOn: false,
		firstLayerWatched: false,
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const books = (fields: {
	readonly target: number
	readonly status?: ProductStatus
	readonly stock?: number
	readonly plates?: ReadonlyArray<PlateRecord>
	readonly runs?: ReadonlyArray<readonly [PlateRecord, number]>
	readonly entries?: ReadonlyArray<QueueEntryRecord>
	readonly orders?: ReadonlyArray<OrderRecord>
}): PlanningBooks => ({
	products: [
		{
			id: hotelId,
			sku: hotelSku,
			status: fields.status ?? "active",
			stockTarget: Option.some(fields.target),
		},
	],
	stock: [{ productId: hotelId, quantity: fields.stock ?? 0 }],
	plates: fields.plates ?? [plate("d1", "hotel")],
	runs: new Map([[hotelId, new Map((fields.runs ?? []).map(([of, count]) => [of.id, count]))]]),
	entries: fields.entries ?? [],
	orders: fields.orders ?? [],
})

const namesOf = (runs: ReadonlyArray<PlannedRun>) => runs.map((run) => run.plate.name).toSorted()

describe("planQueue", () => {
	it("covers the target and the item owed to a buyer, then adds nothing the second time", () => {
		const order = paidOrder("f1", "2026-12-01")
		const shelves = books({ target: 2, stock: -1, orders: [order] })
		const first = planQueue(shelves)

		expect(first.runs.map((run) => run.orderId)).toStrictEqual([
			Option.some(order.id),
			Option.none(),
			Option.none(),
		])
		expect(
			planQueue({ ...shelves, entries: first.runs.map((run, index) => entry(run, index)) }).runs,
		).toStrictEqual([])
	})

	it("rounds up to whole runs, counting only the stock runs already queued", () => {
		const four = plate("d1", "four", 4)
		const run = { plate: four, orderId: Option.none() }
		const planned = (entries: ReadonlyArray<QueueEntryRecord>) =>
			planQueue(books({ target: 5, plates: [four], entries })).runs.length

		expect(planned([])).toBe(2)
		expect(planned([entry(run, 1)])).toBe(1)
		expect(planned([entry(run, 1, "personal")])).toBe(2)
	})

	it("plans a product from its first way when no way is under way", () => {
		const single = plate("d1", "single")
		const bigPlate = plate("d2", "big", 4, 2)
		const plan = planQueue(books({ target: 4, plates: [single, bigPlate] }))

		expect(namesOf(plan.runs)).toStrictEqual(["single", "single", "single", "single"])
	})

	it("finishes the way that has parts printed before it starts another", () => {
		const single = plate("d1", "single")
		const body = plate("d2", "body", 1, 2)
		const lid = plate("d3", "lid", 1, 2)
		const plan = planQueue(books({ target: 1, plates: [single, body, lid], runs: [[body, 1]] }))

		expect(namesOf(plan.runs)).toStrictEqual(["lid"])
	})

	it("finishes a way with an unfinished set, not one that only ran in the past", () => {
		const a1 = plate("d1", "a1", 1, 1)
		const b1 = plate("d2", "b1", 1, 1)
		const c2 = plate("d3", "c2", 1, 2)
		const d2 = plate("d4", "d2", 1, 2)
		const plan = planQueue(
			books({
				target: 1,
				plates: [a1, b1, c2, d2],
				runs: [
					[a1, 1],
					[b1, 1],
					[c2, 1],
				],
			}),
		)

		expect(namesOf(plan.runs)).toStrictEqual(["d2"])
	})

	it("counts a run queued for an order toward that order, whichever way it is on", () => {
		const a1 = plate("d1", "a1", 1, 1)
		const b1 = plate("d2", "b1", 1, 1)
		const c2 = plate("d3", "c2", 1, 2)
		const order = paidOrder("f1", "2026-12-10")
		const queued = entry({ plate: c2, orderId: Option.some(order.id) }, 1)
		const plan = planQueue(
			books({
				target: 0,
				stock: -1,
				plates: [a1, b1, c2],
				runs: [[a1, 1]],
				entries: [queued],
				orders: [order],
			}),
		)

		expect(plan.runs).toStrictEqual([])
	})

	describe("a run queued for an order on another way", () => {
		const a1 = plate("d1", "a1", 1, 1)
		const b1 = plate("d2", "b1", 1, 1)
		const c2 = plate("d3", "c2", 1, 2)
		const d2 = plate("d4", "d2", 1, 2)
		const forOrder = (
			order: ReturnType<typeof paidOrder>,
			queued: ReadonlyArray<PlateRecord>,
			firstIndex = 1,
		) =>
			queued.map((queuedPlate, index) =>
				entry({ plate: queuedPlate, orderId: Option.some(order.id) }, firstIndex + index),
			)

		it("counts only the whole sets, so half of the order is still planned", () => {
			const twoItems = paidOrder("f1", "2026-12-10", 2)
			const plan = planQueue(
				books({
					target: 0,
					stock: -2,
					plates: [a1, b1, c2, d2],
					runs: [[a1, 1]],
					entries: forOrder(twoItems, [c2, d2]),
					orders: [twoItems],
				}),
			)

			expect(namesOf(plan.runs)).toStrictEqual(["b1"])
		})

		it("plans the missing plate of a set the owner started for the order", () => {
			const order = paidOrder("f1", "2026-12-10")
			const plan = planQueue(
				books({
					target: 0,
					stock: -1,
					plates: [a1, b1, c2, d2],
					runs: [[a1, 1]],
					entries: forOrder(order, [c2]),
					orders: [order],
				}),
			)

			expect(namesOf(plan.runs)).toStrictEqual(["d2"])
			expect(plan.runs.map((run) => run.orderId)).toStrictEqual([Option.some(order.id)])
		})

		it("plans the missing plate of a set queued for stock when no other way has history", () => {
			const queued = entry({ plate: c2, orderId: Option.none() }, 1)
			const plan = planQueue(books({ target: 1, plates: [a1, b1, c2, d2], entries: [queued] }))

			expect(namesOf(plan.runs)).toStrictEqual(["d2"])
		})

		it("counts a part of the set that already printed with the plates still queued", () => {
			const order = paidOrder("f1", "2026-12-10")
			const plan = planQueue(
				books({
					target: 0,
					stock: -1,
					plates: [a1, b1, c2, d2],
					runs: [
						[a1, 1],
						[c2, 1],
					],
					entries: forOrder(order, [d2]),
					orders: [order],
				}),
			)

			expect(plan.runs).toStrictEqual([])
		})

		it("covers an order of two with two whole sets queued", () => {
			const twoItems = paidOrder("f1", "2026-12-10", 2)
			const plan = planQueue(
				books({
					target: 0,
					stock: -2,
					plates: [a1, b1, c2, d2],
					runs: [[a1, 1]],
					entries: forOrder(twoItems, [c2, d2, c2, d2]),
					orders: [twoItems],
				}),
			)

			expect(plan.runs).toStrictEqual([])
		})

		it("plans nothing when stock already covers the order, whatever is queued for it", () => {
			const order = paidOrder("f1", "2026-12-10")
			const plan = planQueue(
				books({
					target: 0,
					stock: 0,
					plates: [a1, b1, c2, d2],
					runs: [[a1, 1]],
					entries: forOrder(order, [c2, d2]),
					orders: [order],
				}),
			)

			expect(plan.runs).toStrictEqual([])
		})

		it("treats a queued plate of a one-plate way as a whole set", () => {
			const e2 = plate("d5", "e2", 1, 2)
			const order = paidOrder("f1", "2026-12-10")
			const plan = planQueue(
				books({
					target: 0,
					stock: -1,
					plates: [a1, b1, e2],
					runs: [[a1, 1]],
					entries: forOrder(order, [e2]),
					orders: [order],
				}),
			)

			expect(plan.runs).toStrictEqual([])
		})

		it("still plans only the other plate when a queued plate failed and waits again", () => {
			const order = paidOrder("f1", "2026-12-10")
			const plan = planQueue(
				books({
					target: 0,
					stock: -1,
					plates: [a1, b1, c2, d2],
					runs: [[a1, 1]],
					entries: forOrder(order, [c2]),
					orders: [order],
				}),
			)

			expect(namesOf(plan.runs)).toStrictEqual(["d2"])
		})

		it("counts a waiting part and a queued run once, however many orders queued plates", () => {
			const soon = paidOrder("f1", "2026-12-05", 1)
			const later = paidOrder("f2", "2026-12-20", 2)
			const plan = planQueue(
				books({
					target: 0,
					stock: -3,
					plates: [a1, b1, c2, d2],
					runs: [
						[a1, 1],
						[c2, 1],
					],
					entries: [...forOrder(soon, [d2]), ...forOrder(later, [c2, d2], 5)],
					orders: [soon, later],
				}),
			)

			expect(namesOf(plan.runs)).toStrictEqual(["b1"])
			expect(plan.runs.map((run) => run.orderId)).toStrictEqual([Option.some(later.id)])
		})

		it("adds nothing once the whole set is queued for the order", () => {
			const order = paidOrder("f1", "2026-12-10")
			const plan = planQueue(
				books({
					target: 0,
					stock: -1,
					plates: [a1, b1, c2, d2],
					runs: [[a1, 1]],
					entries: forOrder(order, [c2, d2]),
					orders: [order],
				}),
			)

			expect(plan.runs).toStrictEqual([])
		})
	})

	it("keeps to the way that already has a run queued, and never mixes the ways in one plan", () => {
		const single = plate("d1", "single")
		const bigPlate = plate("d2", "big", 4, 2)
		const queued = entry({ plate: bigPlate, orderId: Option.none() }, 1)
		const plan = planQueue(books({ target: 8, plates: [single, bigPlate], entries: [queued] }))

		expect(namesOf(plan.runs)).toStrictEqual(["big"])
	})

	it("plans every plate of the chosen way and none of the other", () => {
		const body = plate("d1", "body", 1, 2)
		const lid = plate("d2", "lid", 1, 2)
		const single = plate("d3", "single", 1, 1)
		const plan = planQueue(books({ target: 2, plates: [body, lid, single] }))

		expect(namesOf(plan.runs)).toStrictEqual(["single", "single"])

		const onlySet = planQueue(books({ target: 2, plates: [body, lid] }))

		expect(namesOf(onlySet.runs)).toStrictEqual(["body", "body", "lid", "lid"])
	})

	it("queues each plate of a set, less the parts already printed", () => {
		const body = plate("d1", "body")
		const roof = plate("d2", "roof")
		const { runs } = planQueue(books({ target: 3, plates: [body, roof], runs: [[body, 2]] }))

		expect(namesOf(runs)).toStrictEqual(["body", "roof", "roof", "roof"])
	})

	it("gives an item owed to buyers to the order due last", () => {
		const soon = paidOrder("f1", "2026-12-01")
		const later = paidOrder("f2", "2026-12-08")
		const { runs } = planQueue(books({ target: 0, stock: -1, orders: [later, soon] }))

		expect(runs.map((run) => run.orderId)).toStrictEqual([Option.some(later.id)])
	})

	it("queues only the item a retired product owes a buyer, never its target", () => {
		const order = paidOrder("f1", "2026-12-01")
		const retired = (stock: number) =>
			planQueue(books({ target: 2, status: "retired", stock, orders: [order] })).runs

		expect(retired(-1).map((run) => run.orderId)).toStrictEqual([Option.some(order.id)])
		expect(retired(0)).toStrictEqual([])
	})

	it("reports a short product that no plate makes", () => {
		const plan = planQueue(books({ target: 2, stock: -1, plates: [] }))

		expect(plan).toStrictEqual({ runs: [], unplanned: [{ productSku: hotelSku, short: 3 }] })
	})
})

// A small seeded generator, so a failing case can be replayed from its seed.
const randomInts = (seed: number) => {
	let state = seed

	return (below: number) => {
		state = (state + 0x6d2b79f5) | 0

		let mixed = Math.imul(state ^ (state >>> 15), 1 | state)

		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed

		return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * below)
	}
}

describe("planQueue over random books", () => {
	const scenario = (seed: number) => {
		const int = randomInts(seed)
		const twoDigits = (value: number) => String(value).padStart(2, "0")
		let plateCount = 0
		const ways = Array.from({ length: 1 + int(3) }, (_, index) => {
			const quantity = 1 + int(3)

			return {
				way: index + 1,
				quantity,
				plates: Array.from({ length: 1 + int(3) }, () =>
					plate(`1${(plateCount++).toString(16)}`, `p${plateCount}`, quantity, index + 1),
				),
			}
		})
		const plates = ways.flatMap((way) => way.plates)
		const orders = Array.from({ length: int(4) }, (_, index) =>
			paidOrder(`2${index}`, `2026-12-${twoDigits(1 + int(28))}`, 1 + int(3)),
		)
		const entries = Array.from({ length: int(9) }, (_, index) => {
			const queued = plates[int(plates.length)]
			const order = orders[int(orders.length + 1)]

			return entry(
				{ plate: queued ?? plate("1f", "none"), orderId: Option.fromNullishOr(order?.id) },
				index,
			)
		})
		const runs = plates.map((each): readonly [PlateRecord, number] => [each, int(4)])
		const stock = int(7) - 4
		const target = int(4)

		return { ways, plates, orders, entries, runs, stock, target }
	}

	it("covers every shortage and never makes a whole set more than needed", () => {
		for (let seed = 1; seed <= 3000; seed++) {
			const { ways, plates, orders, entries, runs, stock, target } = scenario(seed)
			const shelves = books({ target, stock, plates, runs, entries, orders })
			const plan = planQueue(shelves)
			const short = Math.max(0, target - stock)
			const printed = new Map(runs.map(([each, count]) => [each.id, count]))
			const unfinished = (way: (typeof ways)[number]) =>
				way.plates.some(
					(each) =>
						(printed.get(each.id) ?? 0) >
						Math.min(...way.plates.map((other) => printed.get(other.id) ?? 0)),
				)
			const queuedOn = (way: (typeof ways)[number]) =>
				entries.filter((queuedEntry) =>
					way.plates.some((each) => Option.contains(queuedEntry.plateId, each.id)),
				)
			// The way that is under way, else the first one.
			const chosen = ways.find((way) => unfinished(way) || queuedOn(way).length > 0) ?? ways[0]
			const made = (way: (typeof ways)[number], withPlan: boolean) => {
				const started = queuedOn(way).some((queuedEntry) => Option.isSome(queuedEntry.orderId))
				const parts = way.plates.map((each) => {
					const waiting =
						(printed.get(each.id) ?? 0) -
						Math.min(...way.plates.map((other) => printed.get(other.id) ?? 0))
					const queued = entries.filter(
						(queuedEntry) =>
							Option.contains(queuedEntry.plateId, each.id) &&
							(way === chosen || Option.isSome(queuedEntry.orderId)),
					).length
					const added = withPlan ? plan.runs.filter((run) => run.plate.id === each.id).length : 0

					return (way === chosen || started ? waiting : 0) + queued + added
				})

				return Math.min(...parts) * way.quantity
			}
			const after = ways.reduce((sum, way) => sum + made(way, true), 0)
			const context = `seed ${seed}`

			expect(after, context).toBeGreaterThanOrEqual(short)

			for (const way of ways) {
				const grew = made(way, true) > made(way, false)

				if (grew) expect(made(way, true) - way.quantity, context).toBeLessThan(short)
			}

			// No order is planned for more than it owes, and only paid orders owe anything.
			const owedByOrder = new Map<string, number>()

			for (const run of plan.runs) {
				if (Option.isSome(run.orderId)) {
					owedByOrder.set(run.orderId.value, (owedByOrder.get(run.orderId.value) ?? 0) + 1)
				}
			}

			expect([...owedByOrder.keys()].every((id) => orders.some((order) => order.id === id))).toBe(
				true,
			)
		}
	})
})
