import { Option, Schema } from "effect"
import { AmsUnitName, type AmsUnitReport, type DryPhase } from "../../domain/models/ams-unit"

const Raw = Schema.Record(Schema.String, Schema.Unknown)
type Raw = typeof Raw.Type

// Firmware sends some numbers as either a number or a string.
const Numeric = Schema.Union([Schema.Finite, Schema.FiniteFromString])
const Percent = Schema.Union([Schema.Int, Schema.FiniteFromString.check(Schema.isInt())]).check(
	Schema.isBetween({ minimum: 0, maximum: 100 }),
)
const Minutes = Schema.Union([Schema.Int, Schema.FiniteFromString.check(Schema.isInt())]).check(
	Schema.isGreaterThanOrEqualTo(0),
)
const Hex = Schema.String.check(Schema.isPattern(/^[0-9a-fA-F]+$/u))

const decodeRaw = Schema.decodeUnknownOption(Raw)
const decodeList = Schema.decodeUnknownOption(Schema.Array(Schema.Unknown))
const decodeId = Schema.decodeUnknownOption(Numeric)
const decodePercent = Schema.decodeUnknownOption(Percent)
const decodeMinutes = Schema.decodeUnknownOption(Minutes)
const decodeHex = Schema.decodeUnknownOption(Hex)

const nameOf = (id: number): Option.Option<AmsUnitName> => {
	if (id >= 0 && id <= 3) return Option.some(AmsUnitName.make(`ams${id + 1}`))

	if (id >= 128 && id <= 135) return Option.some(AmsUnitName.make(`amsht${id - 127}`))

	return Option.none()
}

// The drying phase sits in bits 4 to 7 of the unit's info number.
const phaseShift = 4
const phaseMask = 0xf

const phases: ReadonlyArray<DryPhase> = [
	"off",
	"checking",
	"drying",
	"cooling",
	"stopping",
	"error",
	"heaterOutOfControl",
]

const phaseOf = (info: unknown): Option.Option<DryPhase> =>
	decodeHex(info).pipe(
		Option.flatMap((hex) =>
			Option.fromNullishOr(phases[(Number.parseInt(hex, 16) >> phaseShift) & phaseMask]),
		),
	)

// The unit sends no set temperature while idle, as -1.
const setTemperature = (unit: Raw): Option.Option<number> =>
	decodeRaw(unit.dry_setting).pipe(
		Option.flatMap((setting) => decodeId(setting.dry_temperature)),
		Option.filter((degrees) => degrees > 0),
	)

const reportOf = (unit: Raw): Option.Option<AmsUnitReport> =>
	decodeId(unit.id).pipe(
		Option.flatMap(nameOf),
		Option.map((name) => {
			// The one-to-five humidity index runs the other way from the percentage and is never converted, so a unit that sends only the index has no humidity.
			const humidity = decodePercent(unit.humidity_raw)
			const phase = phaseOf(unit.info)
			const minutesLeft = decodeMinutes(unit.dry_time)
			const temperature = setTemperature(unit)

			return {
				unit: name,
				...(Option.isSome(humidity) ? { humidityPercent: humidity.value } : {}),
				...(Option.isSome(phase) ? { dryPhase: phase.value } : {}),
				...(Option.isSome(minutesLeft) ? { dryMinutesLeft: minutesLeft.value } : {}),
				...(Option.isSome(temperature) ? { dryTemperature: temperature.value } : {}),
			}
		}),
	)

// None for a message that lists no unit.
export const decodeAmsUnits = (print: Raw): Option.Option<ReadonlyArray<AmsUnitReport>> =>
	decodeRaw(print.ams).pipe(
		Option.flatMap((ams) => decodeList(ams.ams)),
		Option.map((listed) =>
			listed.flatMap((unit) => decodeRaw(unit).pipe(Option.flatMap(reportOf), Option.toArray)),
		),
		Option.filter((reports) => reports.length > 0),
	)
