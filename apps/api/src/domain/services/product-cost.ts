import { Option } from "effect"
import type { PrintJobOutput, PrintJobRecord } from "../models/print-job"
import type { Product, ProductId } from "../models/product"
import { ProductCost } from "../models/product-cost"
import type { Settings } from "../models/settings"
import { Yen } from "../models/values"
import { filamentCost } from "./filament-cost"
import {
	add,
	apportion,
	type Fraction,
	fraction,
	multiply,
	roundToYen,
	sum,
	toHundredths,
	zero,
} from "./fraction"
import { electricityCost, jobCost } from "./job-cost"

type FilamentLine = {
	readonly name: string
	readonly cost: Fraction
	readonly grams: Fraction
}

// Every job that used the same filament adds to one line, in the order of the keys.
const groupFilaments = (lines: ReadonlyArray<FilamentLine>): ReadonlyArray<FilamentLine> =>
	[...new Set(lines.map((line) => line.name))].sort().map((name) => {
		const same = lines.filter((line) => line.name === name)

		return {
			name,
			cost: sum(same.map((line) => line.cost)),
			grams: sum(same.map((line) => line.grams)),
		}
	})

const itemsOf = (
	outputs: ReadonlyArray<PrintJobOutput>,
	counts: (id: ProductId) => boolean,
): number =>
	outputs
		.filter((output) => counts(output.productId))
		.reduce((total, output) => total + output.quantity, 0)

// What a job's cost is split over. A plate run spends filament on its plate's whole list, whether or not that run completed an item of a plate set.
const printed = (job: PrintJobRecord): ReadonlyArray<PrintJobOutput> =>
	Option.isSome(job.plateId) ? job.plateOutputs : job.outputs

export const productCost = ({
	product,
	designProductIds,
	jobs,
	settings,
}: {
	readonly product: Pick<Product, "id" | "designId">
	readonly designProductIds: ReadonlySet<ProductId>
	// Every job that started in the range, whatever it printed.
	readonly jobs: ReadonlyArray<PrintJobRecord>
	readonly settings: Settings
}): ProductCost => {
	// Only stock jobs make what is sold, so a print for anything else never moves a unit cost.
	const stockJobs = jobs.filter((job) => job.purpose === "stock")
	const successful = stockJobs.filter((job) => job.outcome === "success")
	const lostStockJobs = stockJobs.filter(
		(job) => job.outcome !== "success" && Option.getOrUndefined(job.designId) === product.designId,
	)
	const isProduct = (id: ProductId) => id === product.id
	const itemsProduced = successful.reduce(
		(total, job) => total + itemsOf(job.outputs, isProduct),
		0,
	)
	const designItems = successful.reduce(
		(total, job) => total + itemsOf(job.outputs, (id) => designProductIds.has(id)),
		0,
	)

	// A job's cost is split over everything it made, including items of other designs.
	const shares = successful
		.filter((job) => itemsOf(printed(job), isProduct) > 0)
		.map((job) => ({
			job,
			share: fraction(
				BigInt(itemsOf(printed(job), isProduct)),
				BigInt(itemsOf(printed(job), () => true)),
			),
		}))
	const filamentLines = shares.flatMap(({ job, share }) =>
		job.filaments.map((usage) => ({
			name: usage.filamentKey,
			cost: multiply(filamentCost([usage]), share),
			grams: multiply(fraction(toHundredths(usage.grams), 100n), share),
		})),
	)
	const electricity = sum(
		shares.map(({ job, share }) =>
			Option.match(job.minutes, {
				onNone: () => zero,
				onSome: (minutes) => multiply(electricityCost(minutes, settings), share),
			}),
		),
	)
	const direct = add(sum(filamentLines.map((line) => line.cost)), electricity)
	const failureShare =
		designItems === 0
			? zero
			: multiply(
					sum(lostStockJobs.map((job) => jobCost(job, settings))),
					fraction(BigInt(itemsProduced), BigInt(designItems)),
				)
	const total = add(direct, failureShare)
	const perItem = (value: Fraction) =>
		multiply(value, fraction(1n, BigInt(Math.max(itemsProduced, 1))))
	// Rounded from the exact total, so it can differ by a yen from dividing the two rounded costs.
	const unitCostYen = itemsProduced === 0 ? Option.none() : Option.some(roundToYen(perItem(total)))

	return new ProductCost({
		itemsProduced,
		directCostYen: roundToYen(direct),
		failureShareYen: roundToYen(failureShare),
		unitCostYen,
		madeOf: Option.match(unitCostYen, {
			onNone: () => [],
			onSome: (unit) => {
				const exact = [
					...groupFilaments(filamentLines).map(({ name, cost, grams }) => ({
						kind: "filament" as const,
						name,
						cost: perItem(cost),
						grams: Option.some(
							Number((perItem(grams).numerator * 10n) / perItem(grams).denominator) / 10,
						),
					})),
					{
						kind: "electricity" as const,
						name: "electricity",
						cost: perItem(electricity),
						grams: Option.none<number>(),
					},
					{
						kind: "failures" as const,
						name: "failures",
						cost: perItem(failureShare),
						grams: Option.none<number>(),
					},
				].filter((line) => line.kind === "filament" || line.cost.numerator > 0n)
				const yen = apportion(
					exact.map((line) => line.cost),
					unit,
				)

				return exact.map((line, index) => ({
					kind: line.kind,
					name: line.name,
					grams: line.grams,
					quantity: Option.none<number>(),
					costYen: yen[index] ?? Yen.make(0),
				}))
			},
		}),
	})
}
