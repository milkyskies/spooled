import { Schema } from "effect"
import { NozzlePosition } from "./fitted-position"
import { BedKey, FilamentKey, Name, NozzleKey } from "./values"

// A nozzle on its side with the build plate that is on the printer.
export const FittedSetup = Schema.Struct({
	position: NozzlePosition,
	nozzleKey: NozzleKey,
	nozzleName: Name,
	bedKey: BedKey,
	bedName: Name,
})
export type FittedSetup = typeof FittedSetup.Type

export const FilamentWarning = Schema.Struct({
	filamentKey: FilamentKey,
	filamentName: Name,
	noLimits: Schema.Boolean.annotate({
		description: "True when the filament has no limits, so nothing says what is safe for it.",
	}),
	untestedOn: Schema.Array(FittedSetup).annotate({
		description:
			"The fitted nozzles on which the filament has no passed current test with the fitted build plate.",
	}),
})
export type FilamentWarning = typeof FilamentWarning.Type
