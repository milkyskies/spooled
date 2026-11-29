import type { SoldOrder } from "@/models/sold-order"

export interface MarginRow {
	readonly key: string
	readonly units: number
	readonly salesYen: number
	readonly marginYen: number | undefined
	readonly knownSalesYen: number
	readonly unknownCount: number
}

interface Contribution {
	readonly key: string
	readonly units: number
	readonly salesYen: number
	readonly marginYen: number | undefined
}

const emptyRow = (key: string): MarginRow => ({
	key,
	units: 0,
	salesYen: 0,
	marginYen: undefined,
	knownSalesYen: 0,
	unknownCount: 0,
})

// A row's margin stays undefined until a contribution with a known margin arrives, so a row of unknowns never reads as zero profit.
const addContribution = (row: MarginRow, contribution: Contribution): MarginRow => {
	const base = {
		key: row.key,
		units: row.units + contribution.units,
		salesYen: row.salesYen + contribution.salesYen,
	}

	if (contribution.marginYen === undefined) {
		return {
			...base,
			marginYen: row.marginYen,
			knownSalesYen: row.knownSalesYen,
			unknownCount: row.unknownCount + 1,
		}
	}

	return {
		...base,
		marginYen: (row.marginYen ?? 0) + contribution.marginYen,
		knownSalesYen: row.knownSalesYen + contribution.salesYen,
		unknownCount: row.unknownCount,
	}
}

const sumContributions = (contributions: ReadonlyArray<Contribution>): ReadonlyArray<MarginRow> => {
	const rows = new Map<string, MarginRow>()

	for (const contribution of contributions) {
		rows.set(
			contribution.key,
			addContribution(rows.get(contribution.key) ?? emptyRow(contribution.key), contribution),
		)
	}

	return [...rows.values()].toSorted(
		(left, right) =>
			(right.marginYen ?? Number.NEGATIVE_INFINITY) - (left.marginYen ?? Number.NEGATIVE_INFINITY),
	)
}

const counted = (orders: ReadonlyArray<SoldOrder>) => orders.filter((order) => order.counted)

export const marginByPlatform = (orders: ReadonlyArray<SoldOrder>) =>
	sumContributions(
		counted(orders).map((order) => ({
			key: order.platformKey,
			units: order.items.reduce((total, item) => total + item.quantity, 0),
			salesYen: order.netYen,
			marginYen: order.marginYen,
		})),
	)

export const marginByProduct = (orders: ReadonlyArray<SoldOrder>) =>
	sumContributions(
		counted(orders).flatMap((order) =>
			order.items.map((item) => ({
				key: item.productSku,
				units: item.quantity,
				salesYen: item.quantity * item.unitPriceYen,
				marginYen: item.marginYen,
			})),
		),
	)
