import { Option, Result } from "effect"
import type { FilamentLimits } from "../models/filament-limits"
import type { StudioFilament } from "../models/studio-filament"

export type PresetSettings = Readonly<Record<string, unknown>>

const nozzleKeys = new Set(["nozzle_temperature", "nozzle_temperature_initial_layer"])
const printTemperatureKeys = ["nozzle_temperature", "nozzle_temperature_initial_layer"]
const otherTemperatureKeys = [
	"filament_flush_temp",
	"filament_flush_temp_fast",
	"filament_tower_interface_print_temp",
]
// A system preset carries these, and an imported user preset that keeps them is taken for a system one.
const studioOnlyKeys = new Set(["setting_id", "instantiation", "type"])

// Python's "{:g}": six significant digits, no trailing zeros. fab wrote the presets Studio holds this way, so spooled writes the same text.
export const shortNumber = (value: number) => String(Number(value.toPrecision(6)))

const numbers = (preset: PresetSettings, key: string) => {
	const value = preset[key]

	return (Array.isArray(value) ? value : []).map(Number)
}

// Bambu Studio lists one string per nozzle variant under each key.
const setValues = (preset: Record<string, unknown>, values: Readonly<Record<string, number>>) => {
	for (const [key, value] of Object.entries(values)) {
		const current = preset[key]
		const count = Array.isArray(current) ? current.length : 1

		preset[key] = Array.from({ length: count }, () => shortNumber(value))
	}
}

const celsius = (value: number) => `${shortNumber(value)} °C`

export const checkLimits = (
	entry: StudioFilament,
	limits: Option.Option<FilamentLimits>,
): Result.Result<void, string> => {
	const settings = Object.entries(entry.settings)
	const nozzle = settings.filter(([key]) => nozzleKeys.has(key))
	const bed = settings.filter(([key]) => key.includes("_plate_temp"))

	if (nozzle.length === 0 && bed.length === 0) return Result.void

	if (Option.isNone(limits))
		return Result.fail(
			`${entry.name} has no temperature limits in spooled; set them with the filament skill`,
		)

	const { nozzleMinC, nozzleMaxC, bedMinC, bedMaxC } = limits.value
	const outside = [
		...nozzle.map(([key, value]) => ({ key, value, low: nozzleMinC, high: nozzleMaxC })),
		...bed.map(([key, value]) => ({ key, value, low: bedMinC, high: bedMaxC })),
	].find(({ value, low, high }) => value < low || value > high)

	if (outside === undefined) return Result.void

	return Result.fail(
		`${entry.name} sets ${outside.key} to ${celsius(outside.value)}, outside its ${outside.low} to ${outside.high} °C in spooled`,
	)
}

// A slice applies the same limits to its copy of this preset, and Studio marks the filament changed with "*" wherever the two differ.
export const applyLimits = (
	preset: Record<string, unknown>,
	name: string,
	limits: FilamentLimits,
): Result.Result<void, string> => {
	const low = limits.nozzleMinC
	const high = limits.nozzleMaxC

	for (const key of printTemperatureKeys) {
		const outside = numbers(preset, key).find((value) => value < low || value > high)

		if (outside !== undefined)
			return Result.fail(
				`${name} would print at ${outside.toFixed(0)} °C, outside its ${low} to ${high} °C; set its nozzle temperature in spooled`,
			)
	}

	// Bambu Studio purges at the top of this range when the preset names no purge temperature of its own.
	preset.nozzle_temperature_range_low = [String(low)]
	preset.nozzle_temperature_range_high = [String(high)]

	for (const key of otherTemperatureKeys) {
		const values = preset[key]

		if (!Array.isArray(values)) continue

		preset[key] = values.map((value) =>
			Number(value) === 0 ? value : Math.min(Math.max(Number(value), low), high).toFixed(0),
		)
	}

	if (Option.isSome(limits.maxFlowMm3PerS)) {
		const flow = limits.maxFlowMm3PerS.value

		preset.filament_max_volumetric_speed = numbers(preset, "filament_max_volumetric_speed").map(
			(value) => shortNumber(Math.min(value, flow)),
		)
	}

	return Result.void
}

export type PresetSource = {
	readonly entry: StudioFilament
	readonly base: PresetSettings
	// The vendor bundle's version as Studio writes it, such as 2.9.0.89. Studio silently skips an imported preset without one.
	readonly version: string
	readonly brand: string
	readonly limits: Option.Option<FilamentLimits>
}

// A user preset that stands alone, so Studio offers it for an AMS slot and files it under Custom.
export const buildPreset = ({
	entry,
	base,
	version,
	brand,
	limits,
}: PresetSource): Result.Result<PresetSettings, string> => {
	const checked = checkLimits(entry, limits)

	if (Result.isFailure(checked)) return Result.fail(checked.failure)

	const preset: Record<string, unknown> = Object.fromEntries(
		Object.entries(base).filter(([key]) => !studioOnlyKeys.has(key)),
	)

	setValues(preset, entry.settings)

	if (Option.isSome(limits)) {
		const limited = applyLimits(preset, entry.name, limits.value)

		if (Result.isFailure(limited)) return Result.fail(limited.failure)
	}

	return Result.succeed({
		...preset,
		name: entry.name,
		filament_settings_id: [entry.name],
		filament_id: entry.studioId,
		from: "User",
		inherits: "",
		version,
		filament_vendor: [brand],
	})
}

// The name Studio saves the preset under. A slash cannot be part of a file name.
export const presetFileName = (name: string) => `${name.replaceAll("/", "-")}.json`
