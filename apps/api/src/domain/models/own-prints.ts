import { Schema } from "effect"
import { Yen } from "./values"

const total = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))

export class OwnPrints extends Schema.Class<OwnPrints>("OwnPrints")({
	// What the filament cost when bought. The cash total and the year report already count it inside their spool purchases.
	filamentCostYen: Yen,
	grams: total,
	printCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
}) {}
