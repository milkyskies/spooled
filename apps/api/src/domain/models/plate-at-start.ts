import { Schema } from "effect"
import { PlateFilament } from "./plate"
import { Name } from "./values"

// What is remembered of a run's plate from the moment the run starts, so that a plate sliced again during the print changes nothing.
export const PlateAtStart = Schema.Union([
	// The plate's grams can be charged to this run if its sliced file cannot be read.
	Schema.TaggedStruct("Trusted", {
		plateName: Name,
		filaments: Schema.NonEmptyArray(
			Schema.Struct({
				filamentKey: PlateFilament.fields.filamentKey,
				grams: PlateFilament.fields.grams,
			}),
		),
	}),
	// The reason is a clause, such as "the plate lists no filament grams". unknownPlate is set when no plate has the run's name, as for a print started outside spooled.
	Schema.TaggedStruct("Distrusted", {
		reason: Schema.String,
		unknownPlate: Schema.optionalKey(Schema.Literal(true)),
	}),
])
export type PlateAtStart = typeof PlateAtStart.Type

export const distrusted = (reason: string): PlateAtStart => ({ _tag: "Distrusted", reason })
