import type { SoldOrder } from "@/models/sold-order"

export interface MarginRow {
	readonly key: string
	readonly orders: number
	readonly units: number
	readonly netYen: number
	readonly marginYen: number
	readonly unknownOrders: number
}

interface Contribution {
	readonly key: string
	readonly units: number
	readonly netYen: number
	readonly marginYen: number | undefined
}

const emptyRow = (key: string): MarginRow => ({
	key,
	orders: 0,
	units: 0,
	netYen: 0,
	marginYen: 0,
	unknownOrders: 0,
})

const sumContributions = (contributions: ReadonlyArray<Contribution>): ReadonlyArray<MarginRow> => {
	const rows = new Map<string, MarginRow>()

	for (const contribution of contributions) {
		const row = rows.get(contribution.key) ?? emptyRow(contribution.key)

		rows.set(contribution.key, {
			key: row.key,
			orders: row.orders + 1,
			units: row.units + contribution.units,
			netYen: row.netYen + contribution.netYen,
			marginYen: row.marginYen + (contribution.marginYen ?? 0),
			unknownOrders: row.unknownOrders + (contribution.marginYen === undefined ? 1 : 0),
		})
	}

	return [...rows.values()].toSorted((left, right) => right.marginYen - left.marginYen)
}

const unitCount = (order: SoldOrder) =>
	order.items.reduce((total, item) => total + item.quantity, 0)

export const marginByPlatform = (orders: ReadonlyArray<SoldOrder>) =>
	sumContributions(
		orders
			.filter((order) => order.counted)
			.map((order) => ({
				key: order.platformKey,
				units: unitCount(order),
				netYen: order.netYen,
				marginYen: order.marginYen,
			})),
	)

// An order's margin covers all its items, so each product takes the share its item revenue earned.
export const marginByProduct = (orders: ReadonlyArray<SoldOrder>) =>
	sumContributions(
		orders
			.filter((order) => order.counted)
			.flatMap((order) => {
				const itemsYen = order.items.reduce(
					(total, item) => total + item.quantity * item.unitPriceYen,
					0,
				)

				return order.items.map((item) => {
					const share =
						itemsYen === 0 ? 1 / order.items.length : (item.quantity * item.unitPriceYen) / itemsYen

					return {
						key: item.productSku,
						units: item.quantity,
						netYen: Math.round(order.netYen * share),
						marginYen:
							order.marginYen === undefined ? undefined : Math.round(order.marginYen * share),
					}
				})
			}),
	)
