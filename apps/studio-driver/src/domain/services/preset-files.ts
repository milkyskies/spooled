import { Context, type Effect, Option } from "effect"
import type { FileUnavailable } from "../models/failure"

// One filament preset: the name Studio shows and the settings it holds, as Studio's JSON files write them.
export type FilamentPreset = {
	readonly name: string
	readonly settings: Readonly<Record<string, unknown>>
}

export type DownloadedPresets = {
	readonly path: string
	readonly presets: ReadonlyArray<FilamentPreset>
}

// A system preset with every parent and template merged in, and the version of the vendor bundle it came from.
export type ResolvedPreset = {
	readonly version: string
	readonly settings: Readonly<Record<string, unknown>>
}

export class PresetFiles extends Context.Service<
	PresetFiles,
	{
		// Saves the .bbsflmt at url in the driver's download folder and reads the presets inside.
		readonly download: (url: string) => Effect.Effect<DownloadedPresets, FileUnavailable>
		// Studio's file panel opens in a folder Studio remembers and cua-driver cannot steer it elsewhere, so the bundle goes to that folder instead. The copy carries a name of its own. None when no folder Studio remembers has the name the panel shows.
		readonly placeForPanel: (
			path: string,
			folderName: string,
		) => Effect.Effect<Option.Option<string>, FileUnavailable>
		// Studio's BambuStudio.conf as text, read and never written. None when it cannot be read.
		readonly readStudioConfig: Effect.Effect<Option.Option<string>>
		readonly removePlaced: (path: string) => Effect.Effect<void>
		// The user filament presets Studio keeps on disk, in every account folder.
		readonly userPresets: Effect.Effect<ReadonlyArray<FilamentPreset>, FileUnavailable>
		// A system preset as a slice would use it. None when Studio has no preset of that name.
		readonly systemPreset: (
			name: string,
		) => Effect.Effect<Option.Option<ResolvedPreset>, FileUnavailable>
	}
>()("PresetFiles") {}

const asList = (value: unknown): ReadonlyArray<unknown> => (Array.isArray(value) ? value : [value])

const asNumberOrText = (value: unknown) => {
	if (typeof value !== "string" || value.trim() === "") return value

	const number = Number(value)

	return Number.isNaN(number) ? value : number
}

// Studio rewrites a preset as it saves it: one value per nozzle variant where the file had one for all, "10" for "10.0", and a list where the file had a single value. Two values match when they say the same thing after that.
export const sameSetting = (imported: unknown, saved: unknown) => {
	const a = asList(imported).map(asNumberOrText)
	const b = asList(saved).map(asNumberOrText)
	const equal = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)

	if (a.length === b.length && a.every((value, index) => equal(value, b[index]))) return true

	const [onlyA] = a
	const [onlyB] = b

	return (
		(a.length === 1 && b.every((value) => equal(value, onlyA))) ||
		(b.length === 1 && a.every((value) => equal(value, onlyB)))
	)
}

// The settings of an imported preset that Studio saved differently. Settings Studio dropped, because the preset format no longer has them, do not count.
export const differingSettings = (imported: FilamentPreset, saved: FilamentPreset) =>
	Object.entries(imported.settings)
		.filter(([key, value]) => key in saved.settings && !sameSetting(value, saved.settings[key]))
		.map(([key]) => key)

export const presetNamed = (presets: ReadonlyArray<FilamentPreset>, name: string) =>
	Option.fromNullishOr(presets.find((preset) => preset.name === name))

export type ImportCheck =
	| { readonly kind: "matches" }
	| {
			readonly kind: "differs"
			readonly missing: ReadonlyArray<string>
			readonly differing: ReadonlyArray<{
				readonly name: string
				readonly keys: ReadonlyArray<string>
			}>
	  }

// Whether Studio's user folder now holds every preset of the imported file with the file's settings.
export const checkImport = (
	imported: ReadonlyArray<FilamentPreset>,
	saved: ReadonlyArray<FilamentPreset>,
): ImportCheck => {
	const missing = imported.filter((preset) => Option.isNone(presetNamed(saved, preset.name)))
	const differing = imported.flatMap((preset) =>
		Option.match(presetNamed(saved, preset.name), {
			onNone: () => [],
			onSome: (found) => {
				const keys = differingSettings(preset, found)

				return keys.length === 0 ? [] : [{ name: preset.name, keys }]
			},
		}),
	)

	if (missing.length === 0 && differing.length === 0) return { kind: "matches" }

	return { kind: "differs", missing: missing.map((preset) => preset.name), differing }
}
