import { Schema } from "effect"

// One filament of a sliced plate. The id is the slicer's, counted from 1.
export const SlicedFilament = Schema.Struct({
	id: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
	grams: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
	type: Schema.String,
	colour: Schema.String,
})
export type SlicedFilament = typeof SlicedFilament.Type
