import { Schema } from "effect"
import { Name, NonBlankText, NozzleKey } from "./values"
import { WorkshopItemId } from "./workshop-item"

export const NozzleId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("NozzleId"))
export type NozzleId = typeof NozzleId.Type

export const NozzleDiameterMm = Schema.Literals([0.2, 0.4, 0.6, 0.8]).annotate({
	description: "The nozzle's diameter in mm: 0.2, 0.4, 0.6 or 0.8.",
})
export type NozzleDiameterMm = typeof NozzleDiameterMm.Type

export const NozzleFlow = Schema.Literals(["standard", "high_flow", "e3d_high_flow"]).annotate({
	description:
		"standard, high_flow or e3d_high_flow, which Bambu Studio calls Standard, High Flow and E3D High Flow.",
})
export type NozzleFlow = typeof NozzleFlow.Type

export const NozzleFits = Schema.Literals(["left", "right", "either"]).annotate({
	description:
		"Which side of the X2D the nozzle goes on. left is the direct drive, right is the bowden.",
})
export type NozzleFits = typeof NozzleFits.Type

export const NozzleSerial = Name.annotate({
	description:
		"The serial the printer reports for this nozzle. Two nozzles never share one. Null until it is known. spooled saves it when a print starts on the nozzle the owner chose.",
})

export class Nozzle extends Schema.Class<Nozzle>("Nozzle")({
	id: NozzleId,
	key: NozzleKey,
	name: Name,
	diameterMm: NozzleDiameterMm,
	flow: NozzleFlow,
	material: Name,
	fits: NozzleFits,
	serial: Schema.OptionFromNullOr(NozzleSerial),
	workshopItemId: Schema.OptionFromNullOr(WorkshopItemId),
	notes: Schema.OptionFromNullOr(NonBlankText),
	// A retired nozzle stays recorded, because prints name it, but it can no longer be fitted.
	retiredAt: Schema.OptionFromNullOr(Schema.Date),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
