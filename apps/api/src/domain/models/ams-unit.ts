import { Schema } from "effect"

// The name of an AMS unit, as its slots start: ams1 to ams4, and amsht1 to amsht8 for the AMS HT.
export const AmsUnitName = Schema.String.check(
	Schema.isPattern(/^(ams[1-4]|amsht[1-8])$/u, {
		expected: "an AMS unit from ams1 to ams4 or amsht1 to amsht8",
	}),
).pipe(Schema.brand("AmsUnitName"))
export type AmsUnitName = typeof AmsUnitName.Type

export const DryPhase = Schema.Literals([
	"off",
	"checking",
	"drying",
	"cooling",
	"stopping",
	"error",
	"heaterOutOfControl",
])
export type DryPhase = typeof DryPhase.Type

// What the latest reports say about one AMS unit. A fact the unit never reported is None, so a unit that sends only the one-to-five humidity index has no humidity here.
export class AmsUnitReading extends Schema.Class<AmsUnitReading>("AmsUnitReading")({
	unit: AmsUnitName,
	humidityPercent: Schema.OptionFromNullOr(Schema.Int),
	dryPhase: Schema.OptionFromNullOr(DryPhase),
	dryMinutesLeft: Schema.OptionFromNullOr(Schema.Int),
	dryTemperature: Schema.OptionFromNullOr(Schema.Finite),
}) {}

// What one message from the printer says about one unit. A field the message omits keeps its earlier value.
export type AmsUnitReport = {
	readonly unit: AmsUnitName
	readonly humidityPercent?: number
	readonly dryPhase?: DryPhase
	readonly dryMinutesLeft?: number
	readonly dryTemperature?: number
}
