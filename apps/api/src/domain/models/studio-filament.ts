import { Schema } from "effect"
import { StudioFilamentId } from "./filament"
import { SlicerPreset } from "./filament-settings"
import { NozzleDiameterMm } from "./nozzle"
import { FilamentKey, Name } from "./values"

// One Bambu Studio filament that fab writes for a filament and nozzle size.
export class StudioFilament extends Schema.Class<StudioFilament>("StudioFilament")({
	filamentKey: FilamentKey,
	studioId: StudioFilamentId,
	name: Name.annotate({
		description:
			"The name Bambu Studio shows: the filament's name and the printer part of the base preset, such as PETG black @BBL X2D 0.4 nozzle.",
	}),
	basePreset: SlicerPreset.annotate({
		description: "The Bambu Studio preset that every setting not listed comes from.",
	}),
	diameterMm: NozzleDiameterMm,
	settings: Schema.Record(Schema.String, Schema.Finite).annotate({
		description:
			"Every value spooled sets, under Bambu Studio's own setting names, such as nozzle_temperature, hot_plate_temp or filament_flow_ratio. A setting that is not listed keeps the base preset's value.",
	}),
}) {}
