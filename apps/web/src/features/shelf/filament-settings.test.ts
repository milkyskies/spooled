import { describe, expect, it } from "vitest"
import { noRecipe } from "@/models/filament"
import { nozzleSettingText } from "./filament-settings"

describe("nozzleSettingText", () => {
	it("names the preset and temperature, then each recipe value spooled sets", () => {
		expect(
			nozzleSettingText({
				diameterMm: 0.4,
				slicerPreset: "Generic PETG @BBL X2D 0.4 nozzle",
				nozzleTemperatureC: 250,
				recipe: { ...noRecipe, flowRatio: 0.96, fanMaxSpeedPercent: 40, noFanFirstLayers: 1 },
			}),
		).toBe(
			"0.4 mm: Generic PETG @BBL X2D 0.4 nozzle, 250 °C, flow 0.96, fan at most 40 %, no fan for 1 layer",
		)
	})

	it("leaves out what keeps the preset's value", () => {
		expect(
			nozzleSettingText({
				diameterMm: 0.6,
				slicerPreset: "Generic PETG",
				nozzleTemperatureC: undefined,
				recipe: noRecipe,
			}),
		).toBe("0.6 mm: Generic PETG")
	})
})
