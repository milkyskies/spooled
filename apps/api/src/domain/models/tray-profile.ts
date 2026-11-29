import { Schema } from "effect"
import { ColourHex, FilamentId } from "./filament"

export const TrayProfileId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("TrayProfileId"),
)
export type TrayProfileId = typeof TrayProfileId.Type

// Records that a tray reporting these values holds this filament, as someone once answered with LoadSpool.
export class TrayProfile extends Schema.Class<TrayProfile>("TrayProfile")({
	id: TrayProfileId,
	presetId: Schema.OptionFromNullOr(Schema.String),
	material: Schema.String,
	colourHex: ColourHex,
	filamentId: FilamentId,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
