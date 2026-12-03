import { Schema } from "effect"

export const HeldPresets = Schema.Struct({
	presets: Schema.Array(
		Schema.Struct({
			name: Schema.String,
			filamentId: Schema.OptionFromNullOr(Schema.String),
		}),
	),
})
export type HeldPresets = typeof HeldPresets.Type

export const SystemPreset = Schema.Struct({
	version: Schema.String,
	settings: Schema.Record(Schema.String, Schema.Unknown),
})
export type SystemPreset = typeof SystemPreset.Type

export class PresetNotFound extends Schema.TaggedError<PresetNotFound>()("PresetNotFound", {
	name: Schema.String,
}) {}
