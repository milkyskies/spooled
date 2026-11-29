import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { OrderId, type OrderItem, OrderRecord, PlatformOrderId } from "../models/order"
import { PackagingItemId } from "../models/packaging"
import { PlatformId } from "../models/platform"
import { PrintJobId, PrintJobRecord } from "../models/print-job"
import { Product, ProductId } from "../models/product"
import { defaultSettings } from "../models/settings"
import { SpoolId } from "../models/spool"
import { FilamentKey, Grams, PositiveGrams, Sku, Yen } from "../models/values"
import { type CostBooks, orderDetail } from "./order-margin"

const product = (id: string, sku: string) =>
	new Product({
		id: ProductId.make(id),
		designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b60"),
		sku: Sku.make(sku),
		name: sku,
		variant: Option.none(),
		status: "active",
		stockTarget: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const clip = product("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b61", "CABLE-CLIP-WHITE")
const hook = product("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b62", "HOOK-WHITE")

// 100 g from a 2000 yen spool of 1 kg is 200 yen, so each of the four clips cost 50 yen.
const clipJob = (startedAt: string) =>
	new PrintJobRecord({
		id: PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b63"),
		designId: Option.none(),
		designSlug: Option.none(),
		printerJobId: Option.none(),
		needsReview: false,
		reviewNote: Option.none(),
		startedAt: new Date(startedAt),
		finishedAt: Option.none(),
		minutes: Option.none(),
		plate: Option.none(),
		failureReason: Option.none(),
		source: "manual",
		outcome: "success",
		purpose: "stock",
		notes: Option.none(),
		filaments: [
			{
				spoolId: SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b64"),
				filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
				grams: Grams.make(100),
				spoolPriceYen: Yen.make(2000),
				spoolNetGrams: PositiveGrams.make(1000),
			},
		],
		outputs: [{ productId: clip.id, productSku: clip.sku, quantity: 4 }],
		plateId: Option.none(),
		plateOutputs: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const packagingLine = (
	id: string,
	name: string,
	quantity: number,
	unitCostYen: number,
): CostBooks["packaging"][number] => ({
	productId: clip.id,
	packagingItemId: PackagingItemId.make(id),
	name,
	quantity,
	unitCostYen: Yen.make(unitCostYen),
})

const books = (jobStartedAt: string): CostBooks => ({
	products: [clip, hook],
	jobs: [clipJob(jobStartedAt)],
	packaging: [
		packagingLine("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b65", "Envelope", 1, 30),
		packagingLine("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b66", "Card", 2, 5),
	],
	settings: defaultSettings,
})

const sold = (of: Product, quantity: number): OrderItem => ({
	productId: of.id,
	productSku: of.sku,
	listingId: Option.none(),
	quantity,
	unitPriceYen: Yen.make(500),
	shipWithinDays: Option.none(),
})

const order = (items: ReadonlyArray<OrderItem>) =>
	new OrderRecord({
		id: OrderId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b67"),
		platformId: PlatformId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b68"),
		platformKey: "minne",
		platformOrderId: PlatformOrderId.make("M-1001"),
		orderedAt: new Date("2026-11-29T10:00:00+09:00"),
		status: "paid",
		itemsTotalYen: Yen.make(1000),
		shippingChargedYen: Yen.make(200),
		feeYen: Yen.make(300),
		feeSource: "rule",
		notes: Option.none(),
		items,
		shipments: [],
		shipBy: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

describe("orderDetail", () => {
	it("takes the print cost and all the packaging of every item sold off the net", () => {
		const detail = orderDetail(order([sold(clip, 2)]), books("2026-11-01T00:00:00Z"))

		expect(detail.netYen).toBe(900)
		expect(detail.marginYen).toStrictEqual(Option.some(900 - 2 * (50 + 30 + 2 * 5)))
	})

	it("has no margin when one item of several was never printed", () => {
		const detail = orderDetail(order([sold(clip, 1), sold(hook, 1)]), books("2026-11-01T00:00:00Z"))

		expect(detail.marginYen).toStrictEqual(Option.none())
	})

	it("counts only prints from the 12 months before the order", () => {
		for (const outside of ["2025-11-28T00:00:00Z", "2026-12-01T00:00:00Z"]) {
			const detail = orderDetail(order([sold(clip, 1)]), books(outside))

			expect(detail.marginYen).toStrictEqual(Option.none())
		}
	})
})
