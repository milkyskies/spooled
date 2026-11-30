import { Option } from "effect"
import type { PrintJobOutput, PrintJobRecord } from "../models/print-job"
import type { Product, ProductId } from "../models/product"
import { ProductCost } from "../models/product-cost"
import type { Settings } from "../models/settings"
import { add, fraction, multiply, roundToYen, sum, zero } from "./fraction"
import { jobCost } from "./job-cost"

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
	const direct = sum(
		successful
			.filter((job) => itemsOf(printed(job), isProduct) > 0)
			.map((job) =>
				multiply(
					jobCost(job, settings),
					fraction(
						BigInt(itemsOf(printed(job), isProduct)),
						BigInt(itemsOf(printed(job), () => true)),
					),
				),
			),
	)
	const failureShare =
		designItems === 0
			? zero
			: multiply(
					sum(lostStockJobs.map((job) => jobCost(job, settings))),
					fraction(BigInt(itemsProduced), BigInt(designItems)),
				)

	return new ProductCost({
		itemsProduced,
		directCostYen: roundToYen(direct),
		failureShareYen: roundToYen(failureShare),
		// Rounded from the exact total, so it can differ by a yen from dividing the two rounded costs.
		unitCostYen:
			itemsProduced === 0
				? Option.none()
				: Option.some(
						roundToYen(multiply(add(direct, failureShare), fraction(1n, BigInt(itemsProduced)))),
					),
	})
}
