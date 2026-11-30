import { describe, expect, it } from "vitest"
import { bedSettingText, nozzleSettingText } from "./filament-settings"

describe("filament settings", () => {
	it("leaves out an unknown nozzle temperature", () => {
		const setting = { diameterMm: 0.4, slicerPreset: "PLA Basic", nozzleTemperatureC: undefined }

		expect(nozzleSettingText(setting)).toBe("0.4 mm: PLA Basic")
		expect(nozzleSettingText({ ...setting, nozzleTemperatureC: 220 })).toBe(
			"0.4 mm: PLA Basic, 220 °C",
		)
	})

	it("says which build plate the filament must not print on", () => {
		const bedType = "Supertack Plate"

		expect(bedSettingText({ bedType, usable: false, bedTemperatureC: 35 })).toBe(
			"Not on Supertack Plate",
		)
		expect(bedSettingText({ bedType, usable: true, bedTemperatureC: 35 })).toBe(
			"Supertack Plate: 35 °C",
		)
	})
})
