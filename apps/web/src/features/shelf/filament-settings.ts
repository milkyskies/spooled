import type { BedSetting, NozzleSetting, Recipe } from "@/models/filament"

const recipeWording: { readonly [Name in keyof Recipe]: (value: number) => string } = {
	flowRatio: (value) => `flow ${value}`,
	fanMinSpeedPercent: (value) => `fan at least ${value} %`,
	fanMaxSpeedPercent: (value) => `fan at most ${value} %`,
	overhangFanSpeedPercent: (value) => `overhang fan ${value} %`,
	noFanFirstLayers: (value) => `no fan for ${value} ${value === 1 ? "layer" : "layers"}`,
	retractionLengthMm: (value) => `retraction ${value} mm`,
	retractionSpeedMmPerS: (value) => `retraction at ${value} mm/s`,
}

const recipeOrder: ReadonlyArray<keyof Recipe> = [
	"flowRatio",
	"fanMinSpeedPercent",
	"fanMaxSpeedPercent",
	"overhangFanSpeedPercent",
	"noFanFirstLayers",
	"retractionLengthMm",
	"retractionSpeedMmPerS",
]

export const recipeTexts = (recipe: Recipe): ReadonlyArray<string> =>
	recipeOrder.flatMap((name) => {
		const value = recipe[name]

		return value === undefined ? [] : [recipeWording[name](value)]
	})

export const nozzleSettingText = (setting: NozzleSetting) => {
	const temperature =
		setting.nozzleTemperatureC === undefined ? [] : [`${setting.nozzleTemperatureC} °C`]
	const values = [setting.slicerPreset, ...temperature, ...recipeTexts(setting.recipe)]

	return `${setting.diameterMm} mm: ${values.join(", ")}`
}

export const bedSettingText = (setting: BedSetting) => {
	if (!setting.usable) return `Not on ${setting.bedType}`
	if (setting.bedTemperatureC === undefined) return setting.bedType

	return `${setting.bedType}: ${setting.bedTemperatureC} °C`
}
