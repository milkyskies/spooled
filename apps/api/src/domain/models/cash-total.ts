import { Schema } from "effect"

export class CashTotal extends Schema.Class<CashTotal>("CashTotal")({
	// Negative when postage on refunded orders passes what the other orders brought in.
	inYen: Schema.Int,
	outYen: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
	// Negative until everything spent has been earned back.
	netYen: Schema.Int,
}) {}
