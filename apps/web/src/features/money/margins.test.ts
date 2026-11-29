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

const hotel = (quantity: number, marginYen: number | undefined): SoldItem => ({
	productSku: "HOTEL",
	quantity,
	unitPriceYen: 3000,
	marginYen,
})
const tag = (quantity: number, marginYen: number | undefined): SoldItem => ({
	productSku: "TAG",
	quantity,
	unitPriceYen: 1000,
	marginYen,
})

describe("marginByPlatform", () => {
	it("sums margin per platform and leaves out cancelled and refunded orders", () => {
		const rows = marginByPlatform([
			order("minne", 3000, 2500, [hotel(1, 2500)]),
			order("minne", 1000, 800, [tag(1, 800)]),
			order("creema", 3000, 2600, [hotel(1, 2600)]),
			order("creema", 3000, 2600, [hotel(1, 2600)], "refunded"),
			order("minne", 1000, 800, [tag(1, 800)], "cancelled"),
		])

		expect(rows).toEqual([
			{
				key: "minne",
				units: 2,
				salesYen: 4000,
				marginYen: 3300,
				knownSalesYen: 4000,
				unknownCount: 0,
			},
			{
				key: "creema",
				units: 1,
				salesYen: 3000,
				marginYen: 2600,
				knownSalesYen: 3000,
				unknownCount: 0,
			},
		])
	})

	it("leaves the margin unknown instead of zero when no order has a cost", () => {
		const [row] = marginByPlatform([order("base", 1000, undefined, [tag(1, undefined)])])

		expect(row?.unknownCount).toBe(1)
		expect(row?.marginYen).toBeUndefined()
	})
})

describe("marginByProduct", () => {
	it("sums the item margins the API reports", () => {
		const rows = marginByProduct([
			order("minne", 4000, 2000, [hotel(1, 1800), tag(1, 200)]),
			order("creema", 2000, 600, [tag(2, 600)]),
		])

		expect(rows.map((row) => [row.key, row.units, row.marginYen])).toEqual([
			["HOTEL", 1, 1800],
			["TAG", 3, 800],
		])
	})

	it("counts items of unknown margin and keeps them out of the sum and the percentage base", () => {
		const [row] = marginByProduct([
			order("minne", 1000, 400, [tag(1, 400)]),
			order("minne", 1000, undefined, [tag(1, undefined)]),
		])

		expect(row).toEqual({
			key: "TAG",
			units: 2,
			salesYen: 2000,
			marginYen: 400,
			knownSalesYen: 1000,
			unknownCount: 1,
		})
	})
})
