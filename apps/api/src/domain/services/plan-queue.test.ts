import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { OrderId, OrderRecord, PlatformOrderId } from "../models/order"
import { PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import { PlatformId } from "../models/platform"
import type { PrintPurpose } from "../models/print-job"
import { ProductId, type ProductStatus } from "../models/product"
import { QueueEntryId, QueueEntryRecord, type QueueStatus } from "../models/queue-entry"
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

const entry = (
	run: PlannedRun,
	index: number,
	purpose: PrintPurpose = "stock",
	status: QueueStatus = "queued",
) =>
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
		status,
		printJobId: Option.none(),
		printAnyway: false,
		pinnedPlace: Option.none(),
		pinnedStartAt: Option.none(),
		pinnedVersionId: Option.none(),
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

type Way = {
	readonly way: number
	readonly quantity: number
	readonly plates: ReadonlyArray<PlateRecord>
}

const seedCount = Number(process.env.PLANNER_SEEDS ?? 3000)

describe("planQueue over random books", () => {
	const scenario = (seed: number) => {
		const int = randomInts(seed)
		const pick = <T>(items: ReadonlyArray<T>): T | undefined => items[int(items.length)]
		const twoDigits = (value: number) => String(value).padStart(2, "0")
		let plateCount = 0
		const ways: ReadonlyArray<Way> = Array.from({ length: 1 + int(3) }, (_, index) => {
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
		// An entry can name an order that is no longer open, such as one cancelled after the run was queued.
		const ghost = OrderId.make(uuid("2f"))
		const purposes: ReadonlyArray<PrintPurpose> = [
			"stock",
			"stock",
			"stock",
			"personal",
			"test",
			"gift",
		]
		const entries = Array.from({ length: int(10) }, (_, index) => {
			const queued = pick(plates)
			const orderIds = [...orders.map((order) => order.id), ghost]
			const orderId = int(3) === 0 ? undefined : pick(orderIds)

			return entry(
				{ plate: queued ?? plate("1f", "none"), orderId: Option.fromNullishOr(orderId) },
				index,
				pick(purposes),
				pick<QueueStatus>(["queued", "printing"]),
			)
		})
		const runs = plates.map((each): readonly [PlateRecord, number] => [each, int(4)])
		const stock = int(7) - 4
		const target = int(4)

		return { ways, plates, orders, entries, runs, stock, target }
	}

	// The items owed to each paid order, which go to the orders due last.
	const owedTo = (orders: ReadonlyArray<OrderRecord>, stock: number) => {
		let unassigned = Math.max(0, -stock)
		const owed = new Map<OrderId, number>()
		const lastDueFirst = orders.toSorted((a, b) => {
			const due = (order: OrderRecord) => Option.getOrElse(order.shipBy, () => "")

			return due(b).localeCompare(due(a)) || b.orderedAt.getTime() - a.orderedAt.getTime()
		})

		for (const order of lastDueFirst) {
			const taken = Math.min(unassigned, order.items[0]?.quantity ?? 0)

			unassigned -= taken
			owed.set(order.id, taken)
		}

		return owed
	}

	const check = (seed: number) => {
		const { ways, plates, orders, entries, runs, stock, target } = scenario(seed)
		const plan = planQueue(books({ target, stock, plates, runs, entries, orders }))
		const context = `seed ${seed}`
		const short = Math.max(0, target - stock)
		const printed = new Map(runs.map(([each, count]) => [each.id, count]))
		const stockEntries = entries.filter((queued) => queued.purpose === "stock")
		const onWay = (way: Way) =>
			stockEntries.filter((queued) =>
				way.plates.some((each) => Option.contains(queued.plateId, each.id)),
			)
		const unfinished = (way: Way) =>
			way.plates.some(
				(each) =>
					(printed.get(each.id) ?? 0) >
					Math.min(...way.plates.map((other) => printed.get(other.id) ?? 0)),
			)
		const startedWays = ways.filter((way) => unfinished(way) || onWay(way).length > 0)
		const chosen = startedWays[0] ?? ways[0]
		const forOrders = (way: Way) => onWay(way).some((queued) => Option.isSome(queued.orderId))
		const plannedOn = (each: PlateRecord, only: "all" | "orders") =>
			plan.runs.filter(
				(run) => run.plate.id === each.id && (only === "all" || Option.isSome(run.orderId)),
			).length
		// What a way holds: parts printed and waiting, parts queued, and parts the plan adds. A way other than the chosen one is credited only for runs queued for an order.
		const partsOf = (way: Way, each: PlateRecord, added: "none" | "all" | "orders") => {
			const waiting =
				(printed.get(each.id) ?? 0) -
				Math.min(...way.plates.map((other) => printed.get(other.id) ?? 0))
			const queued = stockEntries.filter(
				(queuedEntry) =>
					Option.contains(queuedEntry.plateId, each.id) &&
					(way === chosen || Option.isSome(queuedEntry.orderId)),
			).length

			return (
				(way === chosen || forOrders(way) ? waiting : 0) +
				queued +
				(added === "none" ? 0 : plannedOn(each, added))
			)
		}
		const made = (way: Way, added: "none" | "all" | "orders") =>
			Math.min(...way.plates.map((each) => partsOf(way, each, added))) * way.quantity
		const total = (added: "none" | "all" | "orders") =>
			ways.reduce((sum, way) => sum + made(way, added), 0)

		expect(total("all"), `${context}: every shortage is covered`).toBeGreaterThanOrEqual(short)

		for (const way of ways) {
			if (made(way, "all") > made(way, "none")) {
				expect(
					made(way, "all") - way.quantity,
					`${context}: way ${way.way} is not given a whole set more than needed`,
				).toBeLessThan(short)
			}

			const complete = Math.min(...way.plates.map((each) => partsOf(way, each, "all")))

			for (const each of way.plates) {
				if (plannedOn(each, "all") > 0) {
					expect(
						partsOf(way, each, "all"),
						`${context}: a planned ${each.name} wastes a part of way ${way.way}`,
					).toBe(complete)
				}
			}
		}

		const owed = owedTo(orders, stock)
		const owedTotal = [...owed.values()].reduce((sum, units) => sum + units, 0)

		expect(
			total("orders"),
			`${context}: what orders owe is covered, or shows as still to print`,
		).toBeGreaterThanOrEqual(Math.min(owedTotal, short))

		for (const run of plan.runs) {
			if (Option.isNone(run.orderId)) continue

			const id = run.orderId.value
			const quantity = run.plate.outputs[0]?.quantity ?? 1
			const forThisOrder = plan.runs.filter(
				(other) => other.plate.id === run.plate.id && Option.contains(other.orderId, id),
			).length

			expect(
				owed.get(id) ?? 0,
				`${context}: a run is planned for an order that owes nothing`,
			).toBeGreaterThan(0)
			expect(
				forThisOrder,
				`${context}: ${run.plate.name} is planned for an order more often than it owes`,
			).toBeLessThanOrEqual(Math.ceil((owed.get(id) ?? 0) / quantity))
		}

		const plannedWays = ways.filter((way) => way.plates.some((each) => plannedOn(each, "all") > 0))
		const allowed = startedWays.length > 0 ? startedWays : [ways[0]]

		expect(
			plannedWays.every((way) => allowed.includes(way)),
			`${context}: a way nothing has started is planned while another could cover`,
		).toBe(true)
	}

	it("keeps the plan whole, never wasteful and covering, over random books", () => {
		for (let seed = 1; seed <= seedCount; seed++) check(seed)
	})
})
