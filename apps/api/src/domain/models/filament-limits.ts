import { Schema } from "effect"
import { bedTemperatureRangeC, nozzleTemperatureRangeC } from "./filament-settings"
import { NonBlankText } from "./values"

// The database check on the flow column is built from this number.
export const maxFlowLimitMm3PerS = 60

const NozzleLimitC = Schema.Int.check(Schema.isBetween(nozzleTemperatureRangeC))

const BedLimitC = Schema.Int.check(Schema.isBetween(bedTemperatureRangeC))

export const FilamentLimitsBasis = Schema.Literals(["maker", "other", "owner"]).annotate({
	description:
		"Who says so. maker is the filament's maker, other a database or a shop, and owner a range the owner approved because no source gives one.",
})
export type FilamentLimitsBasis = typeof FilamentLimitsBasis.Type

export const FilamentLimitsFields = Schema.Struct({
	nozzleMinC: NozzleLimitC.annotate({
		description: "The lowest safe nozzle temperature in °C, a whole number from 150 to 350.",
	}),
	nozzleMaxC: NozzleLimitC.annotate({
		description:
			"The highest safe nozzle temperature in °C, a whole number from 150 to 350 and at least nozzleMinC.",
	}),
	bedMinC: BedLimitC.annotate({
		description: "The lowest safe bed temperature in °C, a whole number from 20 to 120.",
	}),
	bedMaxC: BedLimitC.annotate({
		description:
			"The highest safe bed temperature in °C, a whole number from 20 to 120 and at least bedMinC.",
	}),
	maxFlowMm3PerS: Schema.OptionFromNullOr(
		Schema.Finite.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(maxFlowLimitMm3PerS)),
	).annotate({
		description:
			"The highest safe flow in mm³ per second, above 0 and at most 60. Null when no source gives one.",
	}),
	basis: FilamentLimitsBasis,
	source: NonBlankText.annotate({
		description: "Where each number comes from, such as the label on the spool or a web page.",
	}),
})

// What is safe for a filament, on any printer.
export const FilamentLimits = FilamentLimitsFields.check(
	Schema.makeFilter(
		(limits: typeof FilamentLimitsFields.Type) => limits.nozzleMinC <= limits.nozzleMaxC,
		{ expected: "nozzleMinC at most nozzleMaxC" },
	),
	Schema.makeFilter(
		(limits: typeof FilamentLimitsFields.Type) => limits.bedMinC <= limits.bedMaxC,
		{
			expected: "bedMinC at most bedMaxC",
		},
	),
)
export type FilamentLimits = typeof FilamentLimits.Type
