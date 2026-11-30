import { Option, Schema } from "effect"
import type { NozzlePosition } from "../../domain/models/fitted-position"
import type { FittedReport, NozzleReport } from "../../domain/models/fitted-report"

const Raw = Schema.Record(Schema.String, Schema.Unknown)
type Raw = typeof Raw.Type

// Firmware sends some numbers as either a number or a string.
const Numeric = Schema.Union([Schema.Finite, Schema.FiniteFromString])

const decodeRaw = Schema.decodeUnknownOption(Raw)
const decodeList = Schema.decodeUnknownOption(Schema.Array(Schema.Unknown))
const decodeNumber = Schema.decodeUnknownOption(Numeric)
const decodeString = Schema.decodeUnknownOption(Schema.String)

// Nozzle 1 is the left one and nozzle 0 the right one: NOZZLE_SIDES in ha-bambulab, pybambu/const.py lines 257 to 260 at commit 544f80bb0d0563747c275dcfe46b20b7235a39a1, and physical_extruder_map in Bambu Studio, fdm_bbl_3dp_002_common.json lines 272 to 275 at commit b3a27f6669ef4ae7ecf75f1d5c921b019a97e5da. Ids from 16 on are nozzles in a rack.
const positions: ReadonlyMap<number, NozzlePosition> = new Map([
	[0, "right-nozzle"],
	[1, "left-nozzle"],
])

const object = (value: unknown): Raw => Option.getOrElse(decodeRaw(value), () => ({}))

// The printer writes N/A for a nozzle it cannot name.
const text = (value: unknown): Option.Option<Option.Option<string>> =>
	decodeString(value).pipe(
		Option.map((raw) => raw.trim()),
		Option.map(Option.liftPredicate((trimmed) => trimmed !== "" && trimmed !== "N/A")),
	)

const diameter = (value: unknown): Option.Option<Option.Option<number>> =>
	decodeNumber(value).pipe(Option.map(Option.liftPredicate((millimetres) => millimetres > 0)))

const nozzleReport = (nozzle: Raw): Option.Option<NozzleReport> =>
	decodeNumber(nozzle.id).pipe(
		Option.flatMapNullishOr((id) => positions.get(id)),
		Option.map((position) => {
			const diameterMm = diameter(nozzle.diameter)
			const type = text(nozzle.type)
			const serial = text(nozzle.sn)
			const wear = decodeNumber(nozzle.wear)

			return {
				position,
				...(Option.isSome(diameterMm) ? { diameterMm: diameterMm.value } : {}),
				...(Option.isSome(type) ? { type: type.value } : {}),
				...(Option.isSome(serial) ? { serial: serial.value } : {}),
				...(Option.isSome(wear) ? { wear } : {}),
			}
		}),
	)

// None for a message that says nothing about a nozzle or the build plate.
export const decodeFitted = (print: Raw): Option.Option<FittedReport> => {
	const device = object(print.device)
	const nozzles = Option.getOrElse(decodeList(object(device.nozzle).info), () => []).flatMap(
		(nozzle) => Option.toArray(Option.flatMap(decodeRaw(nozzle), nozzleReport)),
	)
	const bedId = text(object(device.plate).cur_id)

	if (nozzles.length === 0 && Option.isNone(bedId)) return Option.none()

	return Option.some({ nozzles, ...(Option.isSome(bedId) ? { bedId: bedId.value } : {}) })
}
