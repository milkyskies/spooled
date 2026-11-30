import { Equal, Option, Order, Struct } from "effect"
import type { BedType } from "../models/bed"
import type { Filament } from "../models/filament"
import { FilamentTest, type StoredFilamentTest, type TestedSettings } from "../models/filament-test"
import type { NozzlePosition } from "../models/fitted-position"
import type { NozzleDiameterMm } from "../models/nozzle"
import type { BedKey, NozzleKey } from "../models/values"

type FilamentSettings = Pick<Filament, "nozzleSettings" | "bedSettings">

type TestedSetup = {
	readonly position: NozzlePosition
	readonly nozzleKey: NozzleKey
	readonly bedKey: BedKey
}

export const isUsableOn = (
	{ bedSettings }: Pick<FilamentSettings, "bedSettings">,
	bedType: BedType,
): boolean => !bedSettings.some((setting) => setting.bedType === bedType && !setting.usable)

// None without settings for the diameter, and for a build plate type the filament must not print on. A build plate type with no entry prints at the preset's own temperature.
export const settingsFor = (
	filament: FilamentSettings,
	diameterMm: NozzleDiameterMm,
	bedType: BedType,
): Option.Option<TestedSettings> => {
	const nozzle = filament.nozzleSettings.find((setting) => setting.diameterMm === diameterMm)
	const bed = filament.bedSettings.find((setting) => setting.bedType === bedType)

	if (nozzle === undefined || !isUsableOn(filament, bedType)) return Option.none()

	return Option.some({
		slicerPreset: nozzle.slicerPreset,
		nozzleTemperatureC: nozzle.nozzleTemperatureC,
		bedTemperatureC: bed?.bedTemperatureC ?? Option.none(),
	})
}

// Tests of the same moment are ordered by when they were recorded, and then by their uuid v7 ids.
export const newestTestFirst: Order.Order<Pick<FilamentTest, "testedAt" | "createdAt" | "id">> =
	Order.combineAll([
		Order.mapInput(Order.flip(Order.Date), ({ testedAt }) => testedAt),
		Order.mapInput(Order.flip(Order.Date), ({ createdAt }) => createdAt),
		Order.mapInput(Order.flip(Order.String), ({ id }) => id),
	])

const isCurrent = (test: StoredFilamentTest, filament: FilamentSettings) =>
	Option.exists(
		settingsFor(filament, test.nozzleDiameterMm, test.bedType),
		(settings) =>
			settings.slicerPreset === test.slicerPreset &&
			Equal.equals(settings.nozzleTemperatureC, test.nozzleTemperatureC) &&
			Equal.equals(settings.bedTemperatureC, test.bedTemperatureC),
	)

export const describeTests = (
	tests: ReadonlyArray<StoredFilamentTest>,
	filament: FilamentSettings,
): ReadonlyArray<FilamentTest> =>
	tests.toSorted(newestTestFirst).map(
		(test) =>
			new FilamentTest({
				...Struct.omit(test, ["nozzleDiameterMm", "bedType"]),
				current: isCurrent(test, filament),
			}),
	)

// The tests come newest first, so the first current one on the setup decides.
export const isTestedOn = ({ tests }: Pick<Filament, "tests">, setup: TestedSetup): boolean =>
	tests.find(
		(test) =>
			test.current &&
			test.position === setup.position &&
			test.nozzleKey === setup.nozzleKey &&
			test.bedKey === setup.bedKey,
	)?.passed ?? false
