import { Array as Arr, Option, Order } from "effect"
import type { CostEstimate, EstimateGap } from "../models/design-costs"
import type { PlateRecord } from "../models/plate"
import type { ProductId } from "../models/product"
import type { Settings } from "../models/settings"
import type { ListedSpool } from "../models/spool"
import type { FilamentKey } from "../models/values"
import { filamentCost } from "./filament-cost"
import { add, type Fraction, fraction, multiply, roundToYen, sum, zero } from "./fraction"
import { electricityCost } from "./job-cost"
import { plateSet, waysOf } from "./plate-set"

export type EstimateBooks = {
	readonly spools: ReadonlyArray<ListedSpool>
	readonly settings: Settings
}

// An estimate before it is rounded, so a sum of several is rounded only once.
export type ExactEstimate = {
	readonly cost: Option.Option<Fraction>
	readonly gaps: ReadonlyArray<EstimateGap>
	readonly neverBought: ReadonlyArray<FilamentKey>
	readonly electricityIncluded: boolean
}

// Calendar dates written as YYYY-MM-DD and time-ordered ids both sort in time order as text.
const byPurchase = Order.combine(
	Order.mapInput(Order.String, (spool: ListedSpool) => spool.purchasedOn),
	Order.mapInput(Order.String, (spool: ListedSpool) => spool.id),
)

const latestSpool = (
	spools: ReadonlyArray<ListedSpool>,
	key: FilamentKey,
): Option.Option<ListedSpool> =>
	Arr.last(
		Arr.sort(
			spools.filter((spool) => spool.filamentKey === key),
			byPurchase,
		),
	)

const unknownBecause = (
	gap: EstimateGap,
	electricityIncluded: boolean,
	neverBought: ReadonlyArray<FilamentKey> = [],
): ExactEstimate => ({ cost: Option.none(), gaps: [gap], neverBought, electricityIncluded })

export const plateCost = (
	plate: Pick<PlateRecord, "minutes" | "filaments">,
	books: EstimateBooks,
): ExactEstimate => {
	const electricityIncluded = Option.isSome(plate.minutes)

	if (plate.filaments.length === 0) return unknownBecause("no_filaments", electricityIncluded)

	const priced = plate.filaments.map(({ filamentKey, grams }) => ({
		filamentKey,
		usage: Option.map(latestSpool(books.spools, filamentKey), (spool) => ({
			grams,
			spoolPriceYen: spool.priceYen,
			spoolNetGrams: spool.netGrams,
		})),
	}))
	const usages = Option.all(priced.map(({ usage }) => usage))

	if (Option.isNone(usages)) {
		const neverBought = priced
			.filter(({ usage }) => Option.isNone(usage))
			.map(({ filamentKey }) => filamentKey)

		return unknownBecause("filament_never_bought", electricityIncluded, neverBought)
	}

	const electricity = Option.match(plate.minutes, {
		onNone: () => zero,
		onSome: (minutes) => electricityCost(minutes, books.settings),
	})

	return {
		cost: Option.some(add(filamentCost(usages.value), electricity)),
		gaps: [],
		neverBought: [],
		electricityIncluded,
	}
}

// One unknown part leaves the whole sum unknown, because counting it as free would understate the cost.
export const sumEstimates = (estimates: ReadonlyArray<ExactEstimate>): ExactEstimate => {
	if (estimates.length === 0) return unknownBecause("no_plates", false)

	return {
		cost: Option.map(Option.all(estimates.map((estimate) => estimate.cost)), sum),
		gaps: Arr.dedupe(estimates.flatMap((estimate) => estimate.gaps)),
		neverBought: Arr.dedupe(estimates.flatMap((estimate) => estimate.neverBought)),
		electricityIncluded: estimates.every((estimate) => estimate.electricityIncluded),
	}
}

// Every item a plate lists bears the same share of the plate's cost, as it does in the actual unit cost. A product with alternative plates is estimated from its first way, the lowest, which is also the one planned first.
export const estimatedUnitCost = (
	productId: ProductId,
	plates: ReadonlyArray<PlateRecord>,
	books: EstimateBooks,
): ExactEstimate =>
	sumEstimates(
		plateSet(plates, productId, waysOf(plates, productId)[0] ?? 1).map((plate) => {
			const estimate = plateCost(plate, books)
			const items = plate.outputs.reduce((total, output) => total + output.quantity, 0)

			return {
				...estimate,
				cost: Option.map(estimate.cost, (cost) => multiply(cost, fraction(1n, BigInt(items)))),
			}
		}),
	)

export const roundEstimate = (estimate: ExactEstimate): CostEstimate => ({
	costYen: Option.map(estimate.cost, roundToYen),
	gaps: estimate.gaps,
	neverBought: estimate.neverBought,
	electricityIncluded: estimate.electricityIncluded,
})
