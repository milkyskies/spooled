import { Schema } from "effect"
import { DesignId } from "./design"
import { ListingId, ListingStatus } from "./listing"
import { PlateId } from "./plate-id"
import { PlatformKey } from "./platform"
import { PrintPurpose } from "./print-job"
import { ProductId, ProductStatus } from "./product"
import { FilamentKey, Name, Sku, Slug, Yen } from "./values"

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

// What has to be recorded before an estimate can be worked out.
export const EstimateGap = Schema.Literals(["no_plates", "no_filaments", "filament_never_bought"])
export type EstimateGap = typeof EstimateGap.Type

export const CostEstimate = Schema.Struct({
	// Null when any part of the estimate is unknown, and gaps then says why.
	costYen: Schema.OptionFromNullOr(Yen),
	gaps: Schema.Array(EstimateGap),
	neverBought: Schema.Array(FilamentKey),
	// False when the minutes of a plate are not recorded, and its electricity is then left out.
	electricityIncluded: Schema.Boolean,
})
export type CostEstimate = typeof CostEstimate.Type

export const PlateCost = Schema.Struct({
	plateId: PlateId,
	name: Name,
	estimate: CostEstimate,
})
export type PlateCost = typeof PlateCost.Type

export const UnitCostBasis = Schema.Literals(["actual", "estimate"])
export type UnitCostBasis = typeof UnitCostBasis.Type

// What is missing before what is left of a sale can be worked out.
export const LeftGap = Schema.Literals(["fee_rule", "packaging", "unit_cost"])
export type LeftGap = typeof LeftGap.Type

export const ListingCost = Schema.Struct({
	listingId: ListingId,
	platformKey: PlatformKey,
	status: ListingStatus,
	priceYen: Yen,
	// Null when the platform has no fee rule that has started.
	feeYen: Schema.OptionFromNullOr(Yen),
	// Null when no packaging is recorded for the product.
	packagingYen: Schema.OptionFromNullOr(Yen),
	unitCostYen: Schema.OptionFromNullOr(Yen),
	unitCostBasis: Schema.OptionFromNullOr(UnitCostBasis),
	// Before shipping, and negative when a sale would lose money. Null when anything in gaps is missing.
	leftYen: Schema.OptionFromNullOr(Schema.Int),
	gaps: Schema.Array(LeftGap),
})
export type ListingCost = typeof ListingCost.Type

export const ProductCosts = Schema.Struct({
	productId: ProductId,
	sku: Sku,
	name: Name,
	status: ProductStatus,
	stock: Schema.Int,
	estimatedUnitCost: CostEstimate,
	itemsProduced: Count,
	// Null when no items were produced.
	actualUnitCostYen: Schema.OptionFromNullOr(Yen),
	listings: Schema.Array(ListingCost),
})
export type ProductCosts = typeof ProductCosts.Type

export const PurposeSpend = Schema.Struct({
	purpose: PrintPurpose,
	printCount: Count,
	// Null when not one of these prints has recorded filament or minutes.
	spentYen: Schema.OptionFromNullOr(Yen),
})
export type PurposeSpend = typeof PurposeSpend.Type

export class DesignCosts extends Schema.Class<DesignCosts>("DesignCosts")({
	designId: DesignId,
	designSlug: Slug,
	plates: Schema.Array(PlateCost),
	// One run of every plate of the design.
	allPlatesOnce: CostEstimate,
	products: Schema.Array(ProductCosts),
	printCount: Count,
	// Every outcome and purpose. Null when not one print has recorded filament or minutes.
	spentYen: Schema.OptionFromNullOr(Yen),
	spentByPurpose: Schema.Array(PurposeSpend),
	// Prints with no recorded filament or minutes, whose full cost is not known.
	printsMissingRecords: Count,
}) {}
