import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { OrderId, Shipment, ShipmentId } from "../models/order"
import { CalendarDate, Yen } from "../models/values"
import { netYen } from "./order-net"

const parcel = (postageYen: number) =>
	new Shipment({
		id: ShipmentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b30"),
		orderId: OrderId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b31"),
		method: "yu_packet",
		postageYen: Yen.make(postageYen),
		trackingNumber: Option.none(),
		shippedOn: CalendarDate.make("2026-11-29"),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const net = (shippingChargedYen: number, postages: ReadonlyArray<number>) =>
	netYen({
		itemsTotalYen: Yen.make(1500),
		shippingChargedYen: Yen.make(shippingChargedYen),
		feeYen: Yen.make(182),
		shipments: postages.map(parcel),
	})

describe("netYen", () => {
	it("takes the fee and the postage of every parcel off what the buyer paid", () => {
		expect(net(210, [])).toBe(1528)
		expect(net(210, [230, 180])).toBe(1118)
	})

	it("goes below zero when postage costs more than the order brought in", () => {
		expect(net(0, [1500])).toBe(-182)
	})
})
