import type { BedType } from "@/models/bed"
import type { FittedPosition, NozzlePosition } from "@/models/fitted"
import type { Nozzle, NozzleFits, NozzleFlow } from "@/models/nozzle"
import type { SetupChange } from "@/models/queue-entry"

export const positionLabels: Record<FittedPosition, string> = {
	"left-nozzle": "Left nozzle",
	"right-nozzle": "Right nozzle",
	bed: "Build plate",
}

export const flowLabels: Record<NozzleFlow, string> = {
	standard: "standard flow",
	high_flow: "high flow",
	e3d_high_flow: "E3D high flow",
}

export const fitsLabels: Record<NozzleFits, string> = {
	left: "Left only",
	right: "Right only",
	either: "Either side",
}

export const fitsSide = (nozzle: Pick<Nozzle, "fits">, position: NozzlePosition) =>
	nozzle.fits === "either" || nozzle.fits === (position === "left-nozzle" ? "left" : "right")

// From the not_support_bed_type list of the Bambu Lab X2D in Bambu Studio.
const refusedBedTypes: ReadonlySet<BedType> = new Set(["Cool Plate", "3D Effect Plate"])

export const isRefusedOnX2d = (bedType: BedType) => refusedBedTypes.has(bedType)

export const nozzleFacts = (nozzle: Pick<Nozzle, "diameterMm" | "flow" | "material">) =>
	`${nozzle.diameterMm} mm, ${flowLabels[nozzle.flow]}, ${nozzle.material}`

export const setupChangeText = (change: SetupChange) =>
	change.position === "bed"
		? `Build plate: ${change.fittedBedType} → ${change.neededBedType}`
		: `${positionLabels[change.position]}: ${change.fittedDiameterMm} → ${change.neededDiameterMm} mm`

export const slicedForText = (sliced: {
	readonly nozzleDiameterMm: number | undefined
	readonly bedType: BedType | undefined
}): string | undefined => {
	const parts = [
		sliced.nozzleDiameterMm === undefined ? undefined : `${sliced.nozzleDiameterMm} mm nozzle`,
		sliced.bedType,
	].filter((part) => part !== undefined)

	return parts.length === 0 ? undefined : parts.join(", ")
}
