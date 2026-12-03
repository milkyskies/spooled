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

const PresetSettings = Schema.Struct({
	name: Schema.String,
	settings: Schema.Record(Schema.String, Schema.Unknown),
})

export const PresetsToCompare = Schema.Struct({ presets: Schema.Array(PresetSettings) })
export type PresetsToCompare = typeof PresetsToCompare.Type

// What Studio's user folder lacks of the presets spooled would import, or holds with other settings, by preset and key. Both lists are empty when Studio already matches.
export const PresetComparison = Schema.Struct({
	missing: Schema.Array(Schema.String),
	differing: Schema.Array(
		Schema.Struct({ name: Schema.String, keys: Schema.Array(Schema.String) }),
	),
})
export type PresetComparison = typeof PresetComparison.Type
