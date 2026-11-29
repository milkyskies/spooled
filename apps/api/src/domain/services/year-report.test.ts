import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Expense, ExpenseId } from "../models/expense"
import {
	OrderId,
	OrderRecord,
	type OrderStatus,
	PlatformOrderId,
	Shipment,
	ShipmentId,
} from "../models/order"
import { PlatformId } from "../models/platform"
import { CalendarDate, Yen } from "../models/values"
import { yearReport } from "./year-report"

const orderId = OrderId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b70")

const order = ({
	orderedAt,
	status,
	itemsTotalYen,
	shippingChargedYen,
	feeYen,
	shipped,
}: {
	readonly orderedAt: string
	readonly status: OrderStatus
	readonly itemsTotalYen: number
	readonly shippingChargedYen: number
	readonly feeYen: number
	readonly shipped?: { readonly on: string; readonly postageYen: number }
}) =>
	new OrderRecord({
		id: orderId,
		platformId: PlatformId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b71"),
		platformKey: "minne",
		platformOrderId: PlatformOrderId.make(orderedAt),
		orderedAt: new Date(orderedAt),
		status,
		itemsTotalYen: Yen.make(itemsTotalYen),
		shippingChargedYen: Yen.make(shippingChargedYen),
		feeYen: Yen.make(feeYen),
		feeSource: "rule",
		shipBy: Option.none(),
		notes: Option.none(),
		items: [],
		shipments: shipped
			? [
					new Shipment({
						id: ShipmentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b72"),
						orderId,
						method: "yu_packet",
						postageYen: Yen.make(shipped.postageYen),
						trackingNumber: Option.none(),
						shippedOn: CalendarDate.make(shipped.on),
						createdAt: new Date(0),
						updatedAt: new Date(0),
					}),
				]
			: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const expense = (spentOn: string, amountYen: number, depreciationYears?: number) =>
	new Expense({
		id: ExpenseId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b73"),
		spentOn: CalendarDate.make(spentOn),
		category: "equipment",
		description: "Printer",
		vendor: Option.none(),
		amountYen: Yen.make(amountYen),
		depreciationYears: Option.fromUndefinedOr(depreciationYears),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

describe("yearReport", () => {
	it("counts each yen once, in the Japanese year it belongs to", () => {
		const report = yearReport({
			year: 2026,
			orders: [
				// Sent the next January, so its postage belongs to 2027.
				order({
					orderedAt: "2026-12-30T10:00:00+09:00",
					status: "paid",
					itemsTotalYen: 1000,
					shippingChargedYen: 200,
					feeYen: 100,
					shipped: { on: "2027-01-05", postageYen: 230 },
				}),
				// Refunded after shipping, so only the postage counts.
				order({
					orderedAt: "2026-06-01T10:00:00+09:00",
					status: "refunded",
					itemsTotalYen: 5000,
					shippingChargedYen: 500,
					feeYen: 500,
					shipped: { on: "2026-06-02", postageYen: 180 },
				}),
				// Still 2025 in UTC and already 2026 in Japan.
				order({
					orderedAt: "2025-12-31T15:30:00Z",
					status: "delivered",
					itemsTotalYen: 400,
					shippingChargedYen: 0,
					feeYen: 40,
				}),
				order({
					orderedAt: "2025-06-01T10:00:00+09:00",
					status: "delivered",
					itemsTotalYen: 9000,
					shippingChargedYen: 0,
					feeYen: 900,
				}),
			],
			spools: [
				{ purchasedOn: CalendarDate.make("2026-01-01"), priceYen: Yen.make(3000) },
				{ purchasedOn: CalendarDate.make("2025-12-31"), priceYen: Yen.make(2000) },
			],
			expenses: [
				expense("2026-03-01", 500),
				expense("2025-03-01", 700),
				expense("2025-07-01", 120_000, 5),
			],
		})

		expect({ ...report }).toStrictEqual({
			year: 2026,
			revenueYen: 1600,
			platformFeesYen: 140,
			postageYen: 180,
			spoolPurchasesYen: 3000,
			expensesYen: 500,
			depreciationYen: 24_000,
			profitYen: -26_220,
		})
	})
})
