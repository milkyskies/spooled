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
import { cashTotal } from "./cash-total"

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

describe("cashTotal", () => {
	it("counts a depreciated printer at its full price", () => {
		const result = cashTotal({
			orders: [],
			spools: [{ priceYen: Yen.make(1699) }],
			expenses: [expense("2026-11-28", 135311, 3), expense("2026-11-28", 620)],
		})

		expect(result).toMatchObject({ inYen: 0, outYen: 137630, netYen: -137630 })
	})

	it("takes fees and postage off sales, and keeps only the postage of a refunded order", () => {
		const result = cashTotal({
			orders: [
				order({
					orderedAt: "2026-12-30T10:00:00+09:00",
					status: "delivered",
					itemsTotalYen: 1000,
					shippingChargedYen: 200,
					feeYen: 100,
					shipped: { on: "2027-01-05", postageYen: 230 },
				}),
				order({
					orderedAt: "2027-02-01T10:00:00+09:00",
					status: "refunded",
					itemsTotalYen: 5000,
					shippingChargedYen: 500,
					feeYen: 500,
					shipped: { on: "2027-02-02", postageYen: 180 },
				}),
				order({
					orderedAt: "2027-03-01T10:00:00+09:00",
					status: "cancelled",
					itemsTotalYen: 3000,
					shippingChargedYen: 0,
					feeYen: 300,
				}),
			],
			spools: [],
			expenses: [expense("2026-11-28", 300)],
		})

		expect(result).toMatchObject({ inYen: 690, outYen: 300, netYen: 390 })
	})
})
