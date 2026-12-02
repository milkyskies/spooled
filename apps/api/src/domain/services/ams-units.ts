import { Option } from "effect"
import { AmsUnitReading, type AmsUnitReport } from "../models/ams-unit"

const blank = (unit: AmsUnitReport["unit"]) =>
	new AmsUnitReading({
		unit,
		humidityPercent: Option.none(),
		dryPhase: Option.none(),
		dryMinutesLeft: Option.none(),
		dryTemperature: Option.none(),
	})

const merged = (before: AmsUnitReading, report: AmsUnitReport) =>
	new AmsUnitReading({
		unit: before.unit,
		humidityPercent: Option.orElse(
			Option.fromNullishOr(report.humidityPercent),
			() => before.humidityPercent,
		),
		dryPhase: Option.orElse(Option.fromNullishOr(report.dryPhase), () => before.dryPhase),
		dryMinutesLeft: Option.orElse(
			Option.fromNullishOr(report.dryMinutesLeft),
			() => before.dryMinutesLeft,
		),
		dryTemperature: Option.orElse(
			Option.fromNullishOr(report.dryTemperature),
			() => before.dryTemperature,
		),
	})

// The printer sends only what changed, so a unit keeps every field its message leaves out. The units stay in the order of their names.
export const applyUnitReports = (
	units: ReadonlyArray<AmsUnitReading>,
	reports: ReadonlyArray<AmsUnitReport>,
): ReadonlyArray<AmsUnitReading> =>
	reports
		.reduce(
			(held, report) => {
				const before = held.find((unit) => unit.unit === report.unit) ?? blank(report.unit)

				return [...held.filter((unit) => unit.unit !== report.unit), merged(before, report)]
			},
			[...units],
		)
		.toSorted((one, other) => one.unit.localeCompare(other.unit))
