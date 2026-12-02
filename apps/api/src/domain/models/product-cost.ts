import { Schema } from "effect"
import { Yen } from "./values"

export const CostPartKind = Schema.Literals([
	"filament",
	"electricity",
	"failures",
	"part",
	"packaging",
])
export type CostPartKind = typeof CostPartKind.Type

// One part of what a finished item costs, and what it adds in yen.
export const CostPart = Schema.Struct({
	kind: CostPartKind,
	// The filament key, the name of a part or packaging item, or the kind itself for electricity and failures.
	name: Schema.String,
	// Grams of filament in one item. Null for every other kind.
	grams: Schema.OptionFromNullOr(Schema.Number),
	// Pieces in one item. Null for filament, electricity and failures.
	quantity: Schema.OptionFromNullOr(Schema.Int),
	costYen: Yen,
})
export type CostPart = typeof CostPart.Type

export class ProductCost extends Schema.Class<ProductCost>("ProductCost")({
	itemsProduced: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
	directCostYen: Yen,
	failureShareYen: Yen,
	unitCostYen: Schema.OptionFromNullOr(Yen),
	// What the printing of one item adds, by filament, electricity and failures. Their yen add up to unitCostYen. Empty when no items were produced.
	madeOf: Schema.Array(CostPart),
}) {}

// The cost of one item with what is bought for it on top.
export class ProductCostBreakdown extends ProductCost.extend<ProductCostBreakdown>(
	"ProductCostBreakdown",
)({
	// Parts and packaging, each at what the item costs now.
	boughtWith: Schema.Array(CostPart),
	// unitCostYen plus the yen of every bought part. Null when no items were produced.
	totalYen: Schema.OptionFromNullOr(Yen),
}) {}
