import { describe, expect, it } from "vitest"
import { type OrderStatus, type SoldItem, SoldOrder } from "@/models/sold-order"
import { marginByPlatform, marginByProduct } from "./margins"

const order = (
	platformKey: string,
	netYen: number,
	marginYen: number | undefined,
	items: ReadonlyArray<SoldItem>,
	status: OrderStatus = "paid",
) =>
	new SoldOrder({ id: `${platformKey}-${netYen}`, platformKey, status, netYen, marginYen, items })

const hotel = (quantity: number): SoldItem => ({
	productSku: "HOTEL",
	quantity,
	unitPriceYen: 3000,
})
const tag = (quantity: number): SoldItem => ({ productSku: "TAG", quantity, unitPriceYen: 1000 })

describe("marginByPlatform", () => {
	it("sums margin per platform and leaves out cancelled and refunded orders", () => {
		const rows = marginByPlatform([
			order("minne", 3000, 2500, [hotel(1)]),
			order("minne", 1000, 800, [tag(1)]),
			order("creema", 3000, 2600, [hotel(1)]),
			order("creema", 3000, 2600, [hotel(1)], "refunded"),
			order("minne", 1000, 800, [tag(1)], "cancelled"),
		])

		expect(rows).toEqual([
			{ key: "minne", orders: 2, units: 2, netYen: 4000, marginYen: 3300, unknownOrders: 0 },
			{ key: "creema", orders: 1, units: 1, netYen: 3000, marginYen: 2600, unknownOrders: 0 },
		])
	})

	it("counts an order with no margin as unknown instead of zero profit", () => {
		const [row] = marginByPlatform([order("base", 1000, undefined, [tag(1)])])

		expect(row?.unknownOrders).toBe(1)
		expect(row?.marginYen).toBe(0)
	})
})

describe("marginByProduct", () => {
	it("splits an order's margin across its items by item revenue", () => {
		const rows = marginByProduct([order("minne", 4000, 2000, [hotel(1), tag(1)])])

		expect(rows.map((row) => [row.key, row.marginYen, row.netYen])).toEqual([
			["HOTEL", 1500, 3000],
			["TAG", 500, 1000],
		])
	})

	it("adds units across orders", () => {
		const [row] = marginByProduct([
			order("minne", 2000, 1000, [tag(2)]),
			order("creema", 1000, 500, [tag(1)]),
		])

		expect(row).toEqual({
			key: "TAG",
			orders: 2,
			units: 3,
			netYen: 3000,
			marginYen: 1500,
			unknownOrders: 0,
		})
	})
})
