import { createHash } from "node:crypto"
import { Match, Option, Record as Rec } from "effect"
import type { BedType } from "../models/bed"
import { type Filament, type FilamentId, StudioFilamentId } from "../models/filament"
import { type FilamentRecipe, studioSettingOf } from "../models/filament-recipe"
import type { FilamentBedSetting, FilamentNozzleSetting } from "../models/filament-settings"
import { StudioFilament } from "../models/studio-filament"

type Setting = readonly [string, number]

// The migration that gave existing filaments their identifier computes the same md5 in Postgres, so the two must stay equal.
export const studioIdOf = (id: FilamentId): StudioFilamentId =>
	StudioFilamentId.make(`P${createHash("md5").update(id).digest("hex").slice(0, 7)}`)

// Bambu Studio's bed temperature setting for each build plate type. fab knows no key for Supertack and 3D Effect plates.
const plateSettingOf = (bedType: BedType): Option.Option<string> =>
	Match.value(bedType).pipe(
		Match.when("Cool Plate", () => Option.some("cool_plate_temp")),
		Match.when("Engineering Plate", () => Option.some("eng_plate_temp")),
		Match.when("High Temp Plate", () => Option.some("hot_plate_temp")),
		Match.when("Textured PEI Plate", () => Option.some("textured_plate_temp")),
		Match.when("Supertack Plate", () => Option.none()),
		Match.when("3D Effect Plate", () => Option.none()),
		Match.exhaustive,
	)

// The text after the last " @" in a Bambu preset names the printer and nozzle, such as BBL X2D 0.4 nozzle.
export const studioNameOf = (filamentName: string, basePreset: string): string => {
	const at = basePreset.lastIndexOf(" @")

	return at === -1 ? `${filamentName} @${basePreset}` : `${filamentName}${basePreset.slice(at)}`
}

const firstAndOtherLayers = (setting: string, value: number): ReadonlyArray<Setting> => [
	[setting, value],
	[`${setting}_initial_layer`, value],
]

const nozzleTemperature = (nozzle: FilamentNozzleSetting): ReadonlyArray<Setting> =>
	Option.match(nozzle.nozzleTemperatureC, {
		onNone: () => [],
		onSome: (temperature) => firstAndOtherLayers("nozzle_temperature", temperature),
	})

// A usable build plate with a temperature and a key gives its own; an unusable one keeps the preset's, because it never prints.
const bedTemperatures = (beds: ReadonlyArray<FilamentBedSetting>): ReadonlyArray<Setting> =>
	beds.flatMap((bed) =>
		Option.match(
			Option.all([
				plateSettingOf(bed.bedType),
				Option.filter(bed.bedTemperatureC, () => bed.usable),
			]),
			{
				onNone: () => [],
				onSome: ([setting, temperature]) => firstAndOtherLayers(setting, temperature),
			},
		),
	)

const recipeSettings = (recipe: FilamentRecipe): ReadonlyArray<Setting> =>
	Rec.toEntries(studioSettingOf).flatMap(([name, setting]) =>
		Option.match(recipe[name], {
			onNone: () => [],
			onSome: (value): ReadonlyArray<Setting> => [[setting, value]],
		}),
	)

export const studioFilamentsOf = (filament: Filament): ReadonlyArray<StudioFilament> =>
	filament.nozzleSettings.map(
		(nozzle) =>
			new StudioFilament({
				filamentKey: filament.key,
				studioId: filament.studioId,
				name: studioNameOf(filament.name, nozzle.slicerPreset),
				basePreset: nozzle.slicerPreset,
				diameterMm: nozzle.diameterMm,
				settings: Object.fromEntries([
					...nozzleTemperature(nozzle),
					...bedTemperatures(filament.bedSettings),
					...recipeSettings(nozzle.recipe),
				]),
			}),
	)
