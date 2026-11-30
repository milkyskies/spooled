import { Option } from "effect"
import type { Design } from "../models/design"
import { DesignCosts, type ProductCosts, type PurposeSpend } from "../models/design-costs"
import type { ListingRecord } from "../models/listing"
import type { PackagingLine } from "../models/packaging"
import type { PlateRecord } from "../models/plate"
import type { PlatformFee } from "../models/platform"
import { type PrintJobRecord, PrintPurpose } from "../models/print-job"
import type { Product } from "../models/product"
import type { ProductStock } from "../models/stock"
import type { CalendarDate, Yen } from "../models/values"
import { roundToYen, sum } from "./fraction"
import { jobCost } from "./job-cost"
import { listingCost } from "./listing-cost"
import {
	type EstimateBooks,
	estimatedUnitCost,
	plateCost,
	roundEstimate,
	sumEstimates,
} from "./plate-cost"
import { productCost } from "./product-cost"

export type DesignCostBooks = EstimateBooks & {
	readonly plates: ReadonlyArray<PlateRecord>
	readonly products: ReadonlyArray<Product>
	readonly jobs: ReadonlyArray<PrintJobRecord>
	readonly stock: ReadonlyArray<ProductStock>
	readonly listings: ReadonlyArray<ListingRecord>
	readonly packaging: ReadonlyArray<PackagingLine>
	readonly fees: ReadonlyArray<PlatformFee>
	readonly today: CalendarDate
}

const hasAnyRecord = (job: PrintJobRecord): boolean =>
	job.filaments.length > 0 || Option.isSome(job.minutes)

// Prints that were all recorded without filament and minutes cost an unknown amount, not nothing.
const spent = (jobs: ReadonlyArray<PrintJobRecord>, books: DesignCostBooks): Option.Option<Yen> =>
	jobs.length > 0 && !jobs.some(hasAnyRecord)
		? Option.none()
		: Option.some(roundToYen(sum(jobs.map((job) => jobCost(job, books.settings)))))

const spendByPurpose = (
	jobs: ReadonlyArray<PrintJobRecord>,
	books: DesignCostBooks,
): ReadonlyArray<PurposeSpend> =>
	PrintPurpose.literals
		.map((purpose) => {
			const matching = jobs.filter((job) => job.purpose === purpose)

			return { purpose, printCount: matching.length, spentYen: spent(matching, books) }
		})
		.filter(({ printCount }) => printCount > 0)

const productCosts = (
	product: Product,
	designProducts: ReadonlyArray<Product>,
	books: DesignCostBooks,
): ProductCosts => {
	const estimate = roundEstimate(estimatedUnitCost(product.id, books.plates, books))
	const actual = productCost({
		product,
		designProductIds: new Set(designProducts.map((sibling) => sibling.id)),
		jobs: books.jobs,
		settings: books.settings,
	})
	const unitCost = Option.orElse(
		Option.map(actual.unitCostYen, (yen) => ({ yen, basis: "actual" as const })),
		() => Option.map(estimate.costYen, (yen) => ({ yen, basis: "estimate" as const })),
	)

	return {
		productId: product.id,
		sku: product.sku,
		name: product.name,
		status: product.status,
		stock: books.stock.find((counted) => counted.productId === product.id)?.quantity ?? 0,
		estimatedUnitCost: estimate,
		itemsProduced: actual.itemsProduced,
		actualUnitCostYen: actual.unitCostYen,
		listings: books.listings
			.filter((listing) => listing.productId === product.id)
			.map((listing) => listingCost({ ...books, listing, unitCost })),
	}
}

export const designCosts = (
	design: Pick<Design, "id" | "slug">,
	books: DesignCostBooks,
): DesignCosts => {
	const estimates = books.plates
		.filter((plate) => plate.designId === design.id)
		.map((plate) => ({ plate, estimate: plateCost(plate, books) }))
	const products = books.products.filter((product) => product.designId === design.id)
	const jobs = books.jobs.filter((job) => Option.contains(job.designId, design.id))

	return new DesignCosts({
		designId: design.id,
		designSlug: design.slug,
		plates: estimates.map(({ plate, estimate }) => ({
			plateId: plate.id,
			name: plate.name,
			estimate: roundEstimate(estimate),
		})),
		allPlatesOnce: roundEstimate(sumEstimates(estimates.map(({ estimate }) => estimate))),
		products: products.map((product) => productCosts(product, products, books)),
		printCount: jobs.length,
		spentYen: spent(jobs, books),
		spentByPurpose: spendByPurpose(jobs, books),
		printsMissingRecords: jobs.filter(
			(job) => job.filaments.length === 0 || Option.isNone(job.minutes),
		).length,
	})
}
