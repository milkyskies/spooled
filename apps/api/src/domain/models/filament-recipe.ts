import { Option, Schema } from "effect"

// The database checks on the recipe columns are built from these ranges.
export const recipeRanges = {
	flowRatio: { minimum: 0.5, maximum: 1.5 },
	fanSpeedPercent: { minimum: 0, maximum: 100 },
	noFanFirstLayers: { minimum: 0, maximum: 20 },
	retractionLengthMm: { minimum: 0, maximum: 10 },
	retractionSpeedMmPerS: { minimum: 1, maximum: 200 },
}

const FanSpeedPercent = Schema.Int.check(Schema.isBetween(recipeRanges.fanSpeedPercent))

export const FilamentRecipeFields = Schema.Struct({
	flowRatio: Schema.OptionFromOptionalNullOr(
		Schema.Finite.check(Schema.isBetween(recipeRanges.flowRatio)).annotate({
			description: "Bambu Studio's flow ratio, from 0.5 to 1.5.",
		}),
	),
	fanMinSpeedPercent: Schema.OptionFromOptionalNullOr(
		FanSpeedPercent.annotate({
			description: "The lowest part cooling fan speed in percent, a whole number from 0 to 100.",
		}),
	),
	fanMaxSpeedPercent: Schema.OptionFromOptionalNullOr(
		FanSpeedPercent.annotate({
			description:
				"The highest part cooling fan speed in percent, a whole number from 0 to 100 and at least fanMinSpeedPercent.",
		}),
	),
	overhangFanSpeedPercent: Schema.OptionFromOptionalNullOr(
		FanSpeedPercent.annotate({
			description: "The fan speed for overhangs in percent, a whole number from 0 to 100.",
		}),
	),
	noFanFirstLayers: Schema.OptionFromOptionalNullOr(
		Schema.Int.check(Schema.isBetween(recipeRanges.noFanFirstLayers)).annotate({
			description:
				"How many layers at the start print without the fan, a whole number from 0 to 20.",
		}),
	),
	retractionLengthMm: Schema.OptionFromOptionalNullOr(
		Schema.Finite.check(Schema.isBetween(recipeRanges.retractionLengthMm)).annotate({
			description: "The retraction length in mm, from 0 to 10.",
		}),
	),
	retractionSpeedMmPerS: Schema.OptionFromOptionalNullOr(
		Schema.Finite.check(Schema.isBetween(recipeRanges.retractionSpeedMmPerS)).annotate({
			description: "The retraction speed in mm per second, from 1 to 200.",
		}),
	),
})

// The values of one nozzle size that differ from its Bambu Studio base preset. An absent value keeps the base preset's.
export const FilamentRecipe = FilamentRecipeFields.check(
	Schema.makeFilter(
		(recipe: typeof FilamentRecipeFields.Type) =>
			!Option.exists(
				Option.all([recipe.fanMinSpeedPercent, recipe.fanMaxSpeedPercent]),
				([lowest, highest]) => lowest > highest,
			),
		{ expected: "fanMinSpeedPercent at most fanMaxSpeedPercent" },
	),
)
export type FilamentRecipe = typeof FilamentRecipe.Type

export type RecipeValueName = keyof FilamentRecipe

// Bambu Studio's own setting names, from src/libslic3r/PrintConfig.cpp.
export const studioSettingOf: { readonly [Name in RecipeValueName]: string } = {
	flowRatio: "filament_flow_ratio",
	fanMinSpeedPercent: "fan_min_speed",
	fanMaxSpeedPercent: "fan_max_speed",
	overhangFanSpeedPercent: "overhang_fan_speed",
	noFanFirstLayers: "close_fan_the_first_x_layers",
	retractionLengthMm: "filament_retraction_length",
	retractionSpeedMmPerS: "filament_retraction_speed",
}

export const noRecipe: FilamentRecipe = {
	flowRatio: Option.none(),
	fanMinSpeedPercent: Option.none(),
	fanMaxSpeedPercent: Option.none(),
	overhangFanSpeedPercent: Option.none(),
	noFanFirstLayers: Option.none(),
	retractionLengthMm: Option.none(),
	retractionSpeedMmPerS: Option.none(),
}
