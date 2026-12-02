import { Schema } from "effect"
import { BedKey, Name, NonBlankText } from "./values"
import { WorkshopItemId } from "./workshop-item"

export const BedId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("BedId"))
export type BedId = typeof BedId.Type

// The keys of curr_bed_type in Bambu Studio, src/libslic3r/PrintConfig.cpp lines 2089 to 2106 at commit b3a27f6669ef4ae7ecf75f1d5c921b019a97e5da.
export const BedType = Schema.Literals([
	"Cool Plate",
	"Engineering Plate",
	"High Temp Plate",
	"Textured PEI Plate",
	"Supertack Plate",
	"3D Effect Plate",
]).annotate({
	description:
		"Bambu Studio's exact curr_bed_type text. High Temp Plate is the smooth PEI plate, and Supertack Plate is the Bambu Cool Plate SuperTack. Bambu Studio refuses Cool Plate and 3D Effect Plate on the X2D.",
})
export type BedType = typeof BedType.Type

export const ReportedBedId = Name.annotate({
	description:
		"The plate id the printer reports while this build plate is on it, such as P0101. Null until it is known. spooled saves it when a print starts on the build plate the owner chose.",
})

// A removable build plate. A Plate is one print job's layout.
export class Bed extends Schema.Class<Bed>("Bed")({
	id: BedId,
	key: BedKey,
	name: Name,
	bedType: BedType,
	reportedId: Schema.OptionFromNullOr(ReportedBedId),
	workshopItemId: Schema.OptionFromNullOr(WorkshopItemId),
	notes: Schema.OptionFromNullOr(NonBlankText),
	// A retired build plate stays recorded, because prints name it, but it can no longer be fitted.
	retiredAt: Schema.OptionFromNullOr(Schema.Date),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
