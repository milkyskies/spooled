import { Schema } from "effect"
import { SpoolId } from "./spool"

const reportedField = (description: string) =>
	Schema.OptionFromNullOr(Schema.String).annotate({ description })

const reportedTemperature = (description: string) =>
	Schema.OptionFromNullOr(Schema.Finite).annotate({ description })

// What the printer last reported for one slot, gathered over its full and partial reports.
export class SlotReading extends Schema.Class<SlotReading>("SlotReading")({
	material: reportedField("tray_type, such as PETG. Null when the tray reports none."),
	colourHex: reportedField(
		"tray_color as #rrggbb. Null when the printer reports no colour, which is how it writes 00000000.",
	),
	filamentId: reportedField(
		"tray_info_idx: a Bambu filament id such as GFA00, or the id of a user preset such as P80e8cc0.",
	),
	nozzleMinC: reportedTemperature("nozzle_temp_min in °C."),
	nozzleMaxC: reportedTemperature("nozzle_temp_max in °C."),
	at: Schema.Date.annotate({ description: "When the last report that named this slot arrived." }),
}) {}

// What the slot must report once the printer took the setting. A value spooled does not know is not compared.
export class SlotWanted extends Schema.Class<SlotWanted>("SlotWanted")({
	filamentId: Schema.String.annotate({
		description: "The preset's filament id, which Studio sends to the printer as tray_info_idx.",
	}),
	material: Schema.OptionFromNullOr(Schema.String).annotate({
		description: "The filament's material. Null for a preset only Studio holds.",
	}),
	nozzleMinC: Schema.OptionFromNullOr(Schema.Finite).annotate({
		description: "The low end of the filament's nozzle range in spooled. Null when unknown.",
	}),
	nozzleMaxC: Schema.OptionFromNullOr(Schema.Finite).annotate({
		description: "The high end of the filament's nozzle range in spooled. Null when unknown.",
	}),
}) {}

// How spooled reads a slot-set back from the printer's own reports.
export class SlotReadBack extends Schema.Class<SlotReadBack>("SlotReadBack")({
	spoolId: Schema.OptionFromNullOr(SpoolId).annotate({
		description:
			"The spool the slot was set for, which spooled also records as the slot's manual choice. Null when only a preset was named.",
	}),
	wanted: SlotWanted,
	before: Schema.OptionFromNullOr(SlotReading).annotate({
		description:
			"What the slot reported before the write. Null when the printer had not reported it.",
	}),
	reported: Schema.OptionFromNullOr(SlotReading).annotate({
		description:
			"The slot's latest report since the write began. Null until one arrives. A failed write is judged by this one.",
	}),
}) {}
