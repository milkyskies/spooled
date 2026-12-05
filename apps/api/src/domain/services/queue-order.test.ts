import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { ClockTime } from "../models/alert-settings"
import { ListingId } from "../models/listing"
import { OrderId, OrderRecord, type OrderStatus, PlatformOrderId } from "../models/order"
import { PlatformId } from "../models/platform"
import { ProductId } from "../models/product"
import { QueueEntryId, QueueEntryRecord } from "../models/queue-entry"
import { CalendarDate, Sku, Yen } from "../models/values"
import { checkEntry } from "./check-queue-entry"
import type { CurrentSetup } from "./current-setup"
import { estimateQueue, inQueueOrder, withDueDates } from "./queue-order"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const entry = (
	suffix: string,
	fields: {
		readonly dueOn?: string
		readonly priority?: number
		readonly createdAt?: number
		readonly minutes?: number
		readonly orderId?: OrderId
	} = {},
) =>
	new QueueEntryRecord({
		id: QueueEntryId.make(uuid(suffix)),
		plateId: Option.none(),
		plateName: Option.none(),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		designSlug: Option.none(),
		label: Option.some(suffix),
		minutes: Option.fromNullishOr(fields.minutes),
		purpose: "stock",
		orderId: Option.fromNullishOr(fields.orderId),
		dueOn: Option.fromNullishOr(fields.dueOn).pipe(Option.map((day) => CalendarDate.make(day))),
		priority: fields.priority ?? 0,
		status: "queued",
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
		createdAt: new Date(fields.createdAt ?? 0),
		updatedAt: new Date(0),
	})

const nothingFitted: CurrentSetup = {
	leftDiameterMm: Option.none(),
	rightDiameterMm: Option.none(),
	bedType: Option.none(),
}

const anyHourNoGap = {
	hours: { start: ClockTime.make("00:00"), end: ClockTime.make("00:00") },
	gapMinutes: 0,
}

const labelsOf = (entries: ReadonlyArray<QueueEntryRecord>) =>
	entries.map((each) => Option.getOrThrow(each.label))

describe("queue order", () => {
	it("puts the earliest due date first, then the higher priority, then the older entry", () => {
		const ordered = inQueueOrder([
			entry("a1", { priority: 9 }),
			entry("a2", { dueOn: "2026-12-02" }),
			entry("a3", { dueOn: "2026-12-01", createdAt: 2 }),
			entry("a4", { dueOn: "2026-12-01", createdAt: 1 }),
			entry("a5", { dueOn: "2026-12-01", priority: 1, createdAt: 3 }),
		])

		expect(labelsOf(ordered)).toStrictEqual(["a5", "a4", "a3", "a2", "a1"])
	})

	it("dates an order's entry by the day the paid order must ship", () => {
		const order = (suffix: string, status: OrderStatus) =>
			new OrderRecord({
				id: OrderId.make(uuid(suffix)),
				platformId: PlatformId.make(uuid("c1")),
				platformKey: "minne",
				platformOrderId: PlatformOrderId.make(suffix),
				// Already the 21st in Japan.
				orderedAt: new Date("2026-11-20T16:00:00Z"),
				status,
				itemsTotalYen: Yen.make(500),
				shippingChargedYen: Yen.make(0),
				feeYen: Yen.make(0),
				feeSource: "rule",
				shipBy: Option.none(),
				notes: Option.none(),
				items: [7, 3].map((days) => ({
					productId: ProductId.make(uuid("a1")),
					productSku: Sku.make("HOTEL"),
					listingId: Option.some(ListingId.make(uuid("d1"))),
					quantity: 1,
					unitPriceYen: Yen.make(500),
					shipWithinDays: Option.some(days),
				})),
				shipments: [],
				createdAt: new Date(0),
				updatedAt: new Date(0),
			})
		const paid = order("f1", "paid")
		const shipped = order("f2", "shipped")
		const dated = withDueDates(
			[entry("a1", { orderId: paid.id }), entry("a2", { orderId: shipped.id })],
			[paid, shipped],
		)

		expect(dated.map((each) => each.dueOn)).toStrictEqual([
			Option.some("2026-11-24"),
			Option.none(),
		])
	})

	it("adds up minutes from now and is late once a run finishes after its due day in Japan", () => {
		// 22:00 on 1 December in Japan.
		const now = new Date("2026-12-01T13:00:00Z")
		const queue = estimateQueue({
			entries: [
				entry("a1", { dueOn: "2026-12-01", minutes: 119 }),
				entry("a2", { dueOn: "2026-12-01" }),
				entry("a3", { dueOn: "2026-12-01", minutes: 1 }),
				entry("a4", { minutes: 60 }),
			].map((each) => checkEntry(each, Option.none())),
			now,
			onPrinter: Option.none(),
			setup: nothingFitted,
			warningsFor: () => [],
			versionOf: () => ({ version: Option.none(), modelChanged: false }),
			settings: anyHourNoGap,
			orderNumbers: new Map(),
		}).entries

		expect(
			queue.map((each) => [
				Option.getOrThrow(each.label),
				each.estimatedFinishAt.toISOString(),
				each.late,
				each.minutesUnknown,
			]),
		).toStrictEqual([
			["a2", "2026-12-01T13:00:00.000Z", false, true],
			["a3", "2026-12-01T13:01:00.000Z", false, false],
			["a1", "2026-12-01T15:00:00.000Z", true, false],
			["a4", "2026-12-01T16:00:00.000Z", false, false],
		])
	})

	it("names what to change for a queued plate, and nothing when either side is unknown", () => {
		const sliced = (status: "queued" | "printing") =>
			new QueueEntryRecord({
				...entry("a1"),
				status,
				nozzleDiameterMm: Option.some(0.6),
				bedType: Option.some("Textured PEI Plate"),
			})
		const changes = (record: QueueEntryRecord, setup: CurrentSetup) =>
			estimateQueue({
				entries: [checkEntry(record, Option.none())],
				now: new Date(0),
				onPrinter: Option.none(),
				setup,
				warningsFor: () => [],
				versionOf: () => ({ version: Option.none(), modelChanged: false }),
				settings: anyHourNoGap,
				orderNumbers: new Map(),
			}).entries[0]?.setupChanges
		const fitted: CurrentSetup = {
			leftDiameterMm: Option.some(0.4),
			rightDiameterMm: Option.some(0.6),
			bedType: Option.some("Supertack Plate"),
		}

		expect(changes(sliced("queued"), fitted)).toStrictEqual([
			{ position: "left-nozzle", fittedDiameterMm: 0.4, neededDiameterMm: 0.6 },
			{
				position: "bed",
				fittedBedType: "Supertack Plate",
				neededBedType: "Textured PEI Plate",
			},
		])
		expect(changes(sliced("queued"), nothingFitted)).toStrictEqual([])
		expect(changes(entry("a1"), fitted)).toStrictEqual([])
		expect(changes(sliced("printing"), fitted)).toStrictEqual([])
	})
})
