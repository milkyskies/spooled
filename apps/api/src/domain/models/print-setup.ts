import { Schema } from "effect"
import { BedId, BedType } from "./bed"
import { NozzlePosition } from "./fitted-position"
import { NozzleDiameterMm, NozzleId } from "./nozzle"

// The nozzles and the build plate a print ran with. None is unknown.
export const PrintSetup = Schema.Struct({
	leftNozzleId: Schema.OptionFromNullOr(NozzleId),
	rightNozzleId: Schema.OptionFromNullOr(NozzleId),
	bedId: Schema.OptionFromNullOr(BedId),
})
export type PrintSetup = typeof PrintSetup.Type

// One thing to change on the printer before a plate can be printed as it was sliced.
export const SetupChange = Schema.Union([
	Schema.Struct({
		position: NozzlePosition,
		fittedDiameterMm: NozzleDiameterMm,
		neededDiameterMm: NozzleDiameterMm,
	}),
	Schema.Struct({
		position: Schema.Literal("bed"),
		fittedBedType: BedType,
		neededBedType: BedType,
	}),
])
export type SetupChange = typeof SetupChange.Type
