import { Schema } from "effect"
import { SpoolId } from "./spool"
import { Grams } from "./values"

// What one print really took from one spool, which differs from the grams on the print when the spool stopped at 0 g or at full, or was left alone.
export const SpoolCharge = Schema.Struct({
	spoolId: SpoolId,
	// Negative when the grams were later lowered by more than was taken, with the spool left alone.
	takenGrams: Schema.Finite,
	// The highest weight the print has found the spool at, and at least a full spool. A correction never raises the spool above both this and its current weight.
	ceilingGrams: Grams,
})
export type SpoolCharge = typeof SpoolCharge.Type
