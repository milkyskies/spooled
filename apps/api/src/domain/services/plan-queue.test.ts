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
		id: QueueEntryId.make(uuid(`e${index}`)),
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
		const forOrder = (order: ReturnType<typeof paidOrder>, queued: ReadonlyArray<PlateRecord>) =>
			queued.map((queuedPlate, index) =>
				entry({ plate: queuedPlate, orderId: Option.some(order.id) }, index + 1),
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
