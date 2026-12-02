import { Schema } from "effect"
import { SlotName } from "./printer-slot"
import { FilamentKey } from "./values"

export class FilamentColourName extends Schema.Class<FilamentColourName>("FilamentColourName")({
	filamentKey: FilamentKey,
	name: Schema.String.annotate({
		description:
			"The plain colour word of the filament's colour, such as light grey, with flecks added for a flecked filament.",
	}),
}) {}

export class SlotColourName extends Schema.Class<SlotColourName>("SlotColourName")({
	slot: SlotName,
	name: Schema.String.annotate({
		description:
			"Names the colour the printer reports for a slot with no chosen spool: like and the name of the owner's nearest filament when one is near enough, otherwise about and a plain colour word.",
	}),
}) {}

export class ColourNames extends Schema.Class<ColourNames>("ColourNames")({
	filaments: Schema.Array(FilamentColourName).annotate({
		description:
			"One entry for each filament that has a colour. The names are worked out when asked and stored nowhere.",
	}),
	slots: Schema.Array(SlotColourName),
}) {}
