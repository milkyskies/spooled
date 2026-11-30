import { Schema } from "effect"
import { FilamentBedSetting, FilamentNozzleSetting } from "../../domain/models/filament-settings"

export const FilamentNozzleSettingsInput = Schema.Array(FilamentNozzleSetting)
	.annotate({
		description:
			"The Bambu Studio filament preset for each nozzle diameter, each diameter once. A diameter that is not listed has no preset recorded.",
	})
	.check(
		Schema.makeFilter(
			(settings: ReadonlyArray<FilamentNozzleSetting>) =>
				new Set(settings.map((setting) => setting.diameterMm)).size === settings.length,
			{ expected: "each nozzle diameter listed once" },
		),
	)

export const FilamentBedSettingsInput = Schema.Array(FilamentBedSetting)
	.annotate({
		description:
			"The build plate types the filament prints on or must not print on, each type once. Nothing is known about a type that is not listed.",
	})
	.check(
		Schema.makeFilter(
			(settings: ReadonlyArray<FilamentBedSetting>) =>
				new Set(settings.map((setting) => setting.bedType)).size === settings.length,
			{ expected: "each build plate type listed once" },
		),
	)
