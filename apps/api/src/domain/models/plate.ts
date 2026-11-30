import { Schema } from "effect"
import { BedType } from "./bed"
import { DesignId } from "./design"
import { NozzleDiameterMm } from "./nozzle"
import { PlateId } from "./plate-id"
import { PlateSlice } from "./plate-slice"
import { PrintJobOutput, PrintMinutes } from "./print-job"
import { PrintTemperatures } from "./print-temperatures"
import { Readiness } from "./readiness"
import { FilamentKey, Name, PositiveGrams, Slug } from "./values"

// The slicer's estimate of what one run uses of a filament.
export const PlateFilament = Schema.Struct({
	filamentKey: FilamentKey,
	grams: PositiveGrams,
	temperatures: Schema.OptionFromNullOr(PrintTemperatures).annotate({
		description: "Read from the finished slice. Null when unknown.",
	}),
})
export type PlateFilament = typeof PlateFilament.Type

export class Plate extends Schema.Class<Plate>("Plate")({
	id: PlateId,
	designId: DesignId,
	name: Name,
	// The slicer's estimate.
	minutes: Schema.OptionFromNullOr(PrintMinutes),
	notes: Schema.OptionFromNullOr(Schema.String),
	// The setup the plate was sliced for. Null is unknown, which keeps the plate from being ready.
	nozzleDiameterMm: Schema.OptionFromNullOr(NozzleDiameterMm),
	bedType: Schema.OptionFromNullOr(BedType),
	slice: Schema.OptionFromNullOr(PlateSlice).annotate({
		description:
			"Whether the plate's finished slice is current, as last reported. Null means never reported.",
	}),
	// When the list of what one run prints was last changed. Null means never since the plate was created.
	outputsChangedAt: Schema.OptionFromNullOr(Schema.Date),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class PlateRecord extends Plate.extend<PlateRecord>("PlateRecord")({
	designSlug: Slug,
	// What one run of the plate prints. For a product made from several plates, one run prints only a part of each item.
	outputs: Schema.Array(PrintJobOutput),
	filaments: Schema.Array(PlateFilament),
}) {}

export class ListedPlate extends PlateRecord.extend<ListedPlate>("ListedPlate")({
	readiness: Readiness.annotate({
		description: "Whether the plate is ready to print now. It is worked out on every read.",
	}),
}) {}
