import { Schema } from "effect"
import { Yen } from "./values"

export class ProductCost extends Schema.Class<ProductCost>("ProductCost")({
	itemsProduced: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
	directCostYen: Yen,
	failureShareYen: Yen,
	unitCostYen: Schema.OptionFromNullOr(Yen),
}) {}
