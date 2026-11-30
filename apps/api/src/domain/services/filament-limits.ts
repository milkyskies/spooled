import { Option } from "effect"
import type { Filament } from "../models/filament"
import type { FilamentLimits } from "../models/filament-limits"
import { TemperatureOutsideLimits } from "../models/temperature-outside-limits"

type CheckedFilament = Pick<Filament, "key" | "limits" | "nozzleSettings" | "bedSettings">

type CheckedTemperature = Pick<
	TemperatureOutsideLimits,
	"setting" | "settingFor" | "temperatureC"
> & {
	readonly lowest: "nozzleMinC" | "bedMinC"
	readonly highest: "nozzleMaxC" | "bedMaxC"
}

const setTemperatures = ({
	nozzleSettings,
	bedSettings,
}: CheckedFilament): ReadonlyArray<CheckedTemperature> => [
	...nozzleSettings.flatMap(({ diameterMm, nozzleTemperatureC }) =>
		Option.toArray(nozzleTemperatureC).map((temperatureC) => ({
			setting: "nozzleTemperatureC" as const,
			settingFor: `the ${diameterMm} mm nozzle`,
			temperatureC,
			lowest: "nozzleMinC" as const,
			highest: "nozzleMaxC" as const,
		})),
	),
	// A build plate type the filament must not print on is never heated for it.
	...bedSettings
		.filter(({ usable }) => usable)
		.flatMap(({ bedType, bedTemperatureC }) =>
			Option.toArray(bedTemperatureC).map((temperatureC) => ({
				setting: "bedTemperatureC" as const,
				settingFor: `the ${bedType}`,
				temperatureC,
				lowest: "bedMinC" as const,
				highest: "bedMaxC" as const,
			})),
		),
]

const brokenLimit = (
	{ temperatureC, lowest, highest }: CheckedTemperature,
	limits: FilamentLimits,
) => {
	if (temperatureC < limits[lowest]) return Option.some(lowest)
	if (temperatureC > limits[highest]) return Option.some(highest)

	return Option.none()
}

export const temperatureOutsideLimits = (
	filament: CheckedFilament,
): Option.Option<TemperatureOutsideLimits> =>
	Option.flatMap(filament.limits, (limits) =>
		Option.firstSomeOf(
			setTemperatures(filament).map((checked) =>
				Option.map(
					brokenLimit(checked, limits),
					(limit) =>
						new TemperatureOutsideLimits({
							key: filament.key,
							setting: checked.setting,
							settingFor: checked.settingFor,
							temperatureC: checked.temperatureC,
							limit,
							limitC: limits[limit],
						}),
				),
			),
		),
	)
