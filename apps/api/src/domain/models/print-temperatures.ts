import { Schema } from "effect"

// The bounds only catch a number that cannot be a temperature. The filament's limits say what is safe.
const NozzleC = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 500 }))

const BedC = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 200 }))

const fields = Schema.Struct({
	nozzleMinC: NozzleC.annotate({
		description: "The lowest nozzle temperature in °C the filament prints with.",
	}),
	nozzleMaxC: NozzleC.annotate({
		description: "The highest nozzle temperature in °C the filament prints with.",
	}),
	bedC: Schema.OptionFromNullOr(BedC).annotate({
		description:
			"The bed temperature of the plate in °C. Null when the filament does not touch the bed.",
	}),
})

// What one filament of a finished slice prints with.
export const PrintTemperatures = fields.check(
	Schema.makeFilter(
		(temperatures: typeof fields.Type) => temperatures.nozzleMinC <= temperatures.nozzleMaxC,
		{ expected: "nozzleMinC at most nozzleMaxC" },
	),
)
export type PrintTemperatures = typeof PrintTemperatures.Type
