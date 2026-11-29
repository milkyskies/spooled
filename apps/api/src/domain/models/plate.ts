import { Schema } from "effect"
import { DesignId } from "./design"
import { PlateId } from "./plate-id"
import { PrintJobOutput, PrintMinutes } from "./print-job"
import { Name, Slug } from "./values"

export class Plate extends Schema.Class<Plate>("Plate")({
	id: PlateId,
	designId: DesignId,
	name: Name,
	// The slicer's estimate.
	minutes: Schema.OptionFromNullOr(PrintMinutes),
	notes: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class PlateRecord extends Plate.extend<PlateRecord>("PlateRecord")({
	designSlug: Slug,
	// What one run of the plate prints. For a product made from several plates, one run prints only a part of each item.
	outputs: Schema.Array(PrintJobOutput),
}) {}
