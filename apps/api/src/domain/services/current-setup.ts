import { Option } from "effect"
import type { BedType } from "../models/bed"
import type { FittedSetup } from "../models/filament-warning"
import type { Fitted, FittedNozzle } from "../models/fitted"
import type { NozzleDiameterMm } from "../models/nozzle"
import type { PrintSetup, SetupChange } from "../models/print-setup"

export type CurrentSetup = {
	readonly leftDiameterMm: Option.Option<NozzleDiameterMm>
	readonly rightDiameterMm: Option.Option<NozzleDiameterMm>
	readonly bedType: Option.Option<BedType>
}

// What the printer contradicts is not known to be fitted.
const trusted = ({ nozzle, contradicted }: FittedNozzle) =>
	Option.filter(nozzle, () => !contradicted)

const trustedBed = ({ bed }: Fitted) => Option.filter(bed.bed, () => !bed.contradicted)

export const currentSetup = (fitted: Fitted): CurrentSetup => ({
	leftDiameterMm: Option.map(trusted(fitted.leftNozzle), (nozzle) => nozzle.diameterMm),
	rightDiameterMm: Option.map(trusted(fitted.rightNozzle), (nozzle) => nozzle.diameterMm),
	bedType: Option.map(trustedBed(fitted), (bed) => bed.bedType),
})

// Each side whose nozzle is known, with the build plate, when that is known too.
export const fittedSetups = (fitted: Fitted): ReadonlyArray<FittedSetup> =>
	[fitted.leftNozzle, fitted.rightNozzle].flatMap((side) =>
		Option.toArray(Option.all({ nozzle: trusted(side), bed: trustedBed(fitted) })).map(
			({ nozzle, bed }) => ({
				position: side.position,
				nozzleKey: nozzle.key,
				nozzleName: nozzle.name,
				bedKey: bed.key,
				bedName: bed.name,
			}),
		),
	)

export const printSetup = (fitted: Fitted): PrintSetup => ({
	leftNozzleId: Option.map(trusted(fitted.leftNozzle), (nozzle) => nozzle.id),
	rightNozzleId: Option.map(trusted(fitted.rightNozzle), (nozzle) => nozzle.id),
	bedId: Option.map(trustedBed(fitted), (bed) => bed.id),
})

export const unknownSetup: PrintSetup = {
	leftNozzleId: Option.none(),
	rightNozzleId: Option.none(),
	bedId: Option.none(),
}

type SlicedSetup = {
	readonly nozzleDiameterMm: Option.Option<NozzleDiameterMm>
	readonly bedType: Option.Option<BedType>
}

// An item that was contradicted as the run started can be known to be on it later.
export const completeSetup = (setup: PrintSetup, later: PrintSetup): PrintSetup => ({
	leftNozzleId: Option.orElse(setup.leftNozzleId, () => later.leftNozzleId),
	rightNozzleId: Option.orElse(setup.rightNozzleId, () => later.rightNozzleId),
	bedId: Option.orElse(setup.bedId, () => later.bedId),
})

// What to change before a plate can be printed as it was sliced. Unknown on either side asks for no change.
export const setupChanges = (
	needed: SlicedSetup,
	current: CurrentSetup,
): ReadonlyArray<SetupChange> => {
	const nozzle = (
		position: "left-nozzle" | "right-nozzle",
		fitted: Option.Option<NozzleDiameterMm>,
	): ReadonlyArray<SetupChange> =>
		Option.toArray(
			Option.all({ fittedDiameterMm: fitted, neededDiameterMm: needed.nozzleDiameterMm }),
		)
			.filter(({ fittedDiameterMm, neededDiameterMm }) => fittedDiameterMm !== neededDiameterMm)
			.map((change) => ({ position, ...change }))
	const bed: ReadonlyArray<SetupChange> = Option.toArray(
		Option.all({ fittedBedType: current.bedType, neededBedType: needed.bedType }),
	)
		.filter(({ fittedBedType, neededBedType }) => fittedBedType !== neededBedType)
		.map((change) => ({ position: "bed", ...change }))

	return [
		...nozzle("left-nozzle", current.leftDiameterMm),
		...nozzle("right-nozzle", current.rightDiameterMm),
		...bed,
	]
}
