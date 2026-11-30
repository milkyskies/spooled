import type { BedSetting, NozzleSetting } from "@/models/filament"

export const nozzleSettingText = (setting: NozzleSetting) => {
	const temperature =
		setting.nozzleTemperatureC === undefined ? "" : `, ${setting.nozzleTemperatureC} °C`

	return `${setting.diameterMm} mm: ${setting.slicerPreset}${temperature}`
}

export const bedSettingText = (setting: BedSetting) => {
	if (!setting.usable) return `Not on ${setting.bedType}`
	if (setting.bedTemperatureC === undefined) return setting.bedType

	return `${setting.bedType}: ${setting.bedTemperatureC} °C`
}
