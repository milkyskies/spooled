import { Option, Schema } from "effect"
import { PrinterEvent, type PrinterStatus } from "../../domain/models/printer-report"
import { decodeAmsUnits } from "./ams-unit-report"
import { decodeFitted } from "./fitted-report"
import { decodeTrays } from "./tray-report"

const Message = Schema.fromJsonString(
	Schema.Struct({ print: Schema.Record(Schema.String, Schema.Unknown) }),
)

// Firmware sends some numbers and ids as either a number or a string.
const Numeric = Schema.Union([Schema.Finite, Schema.FiniteFromString])
const Whole = Schema.Union([Schema.Int, Schema.FiniteFromString.check(Schema.isInt())])
const Id = Schema.Union([Schema.String, Schema.Finite])
// A nozzle that reads outside these limits is a garbled report, not a temperature.
const nozzleRange = { min: -50, max: 500 }

// The printer keeps the door in bit 23 of a signed 32-bit status number, which is negative on the X2D.
const doorBit = 23

// The air duct lists each fan by a part id that is the fan number times 16. The coarse fan_speed steps of the report round a 60 percent fan to 53, so the duct's own percent is read instead.
const fanParts = { part: 16, leftAux: 32, exhaust: 48, rightAux: 160 }

const AirDuct = Schema.Struct({
	parts: Schema.Array(Schema.Struct({ id: Numeric, state: Numeric })),
})

// A heater packs its current temperature in the low 16 bits and its target in the high ones.
const lowSixteenBits = 0xffff
const currentOf = (packed: number) => packed & lowSixteenBits
const targetOf = (packed: number) => (packed >>> 16) & lowSixteenBits

const PackedHeater = Schema.Struct({ info: Schema.Struct({ temp: Numeric }) })

const SpeedLevel = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 4 }))

const HmsList = Schema.Array(Schema.Struct({ attr: Numeric, code: Numeric }))
const TrayMapping = Schema.NonEmptyArray(Schema.Int)
const SkippedObjects = Schema.Array(Whole)

// A field of an unexpected type is left out, so it cannot hide the state change sent beside it.
const read = <A>(
	schema: Schema.Codec<A, unknown>,
	value: unknown,
	toStatus: (decoded: A) => PrinterStatus,
): PrinterStatus =>
	Option.match(Schema.decodeUnknownOption(schema)(value), {
		onNone: () => ({}),
		onSome: toStatus,
	})

const optional = <K extends string>(key: K, value: number | undefined) =>
	value === undefined ? {} : { [key]: value }

const fanOf = (duct: typeof AirDuct.Type, id: number) =>
	duct.parts.find((part) => part.id === id)?.state

// The X2D reports each extruder under device.extruder.info. Extruder 0 is the right nozzle and 1 the left, as DevDefs.h in Bambu Studio names MAIN_EXTRUDER_ID and DEPUTY_EXTRUDER_ID. temp packs the nozzle's temperature like any heater. snow is the tray it feeds from, the AMS id times 256 plus the slot, and bit 1 of info says filament is in the extruder: ExtderSystemParser::ParseV2_0 in DevExtruderSystem.cpp at Bambu Studio commit 0fb12db.
const Extruders = Schema.Struct({
	info: Schema.Array(
		Schema.Struct({
			id: Numeric,
			temp: Schema.optionalKey(Numeric),
			snow: Schema.optionalKey(Numeric),
			info: Schema.optionalKey(Numeric),
		}),
	),
})

const filamentInExtruderBit = 1

const isLoaded = (info: number) => ((Math.trunc(info) >> filamentInExtruderBit) & 1) === 1

const nozzleHeat = (temp: number | undefined) =>
	temp === undefined ? undefined : { current: currentOf(temp), target: targetOf(temp) }

const extruderStatus = ({ info }: typeof Extruders.Type): PrinterStatus => {
	const right = info.find((extruder) => extruder.id === 0)
	const left = info.find((extruder) => extruder.id === 1)
	const rightNozzle = nozzleHeat(right?.temp)
	const leftNozzle = nozzleHeat(left?.temp)

	return {
		...(rightNozzle === undefined ? {} : { rightNozzle }),
		...(leftNozzle === undefined ? {} : { leftNozzle }),
		...optional("rightNozzleTray", right?.snow),
		...(right?.info === undefined ? {} : { rightNozzleLoaded: isLoaded(right.info) }),
		...optional("leftNozzleTray", left?.snow),
		...(left?.info === undefined ? {} : { leftNozzleLoaded: isLoaded(left.info) }),
	}
}

const device = (print: Readonly<Record<string, unknown>>) =>
	Schema.decodeUnknownOption(
		Schema.Struct({ device: Schema.Record(Schema.String, Schema.Unknown) }),
	)(print)

// The X2D sends no chamber_temper. Its chamber temperature controller carries the reading.
const deviceStatus = (print: Readonly<Record<string, unknown>>): PrinterStatus => {
	const found = device(print)

	if (Option.isNone(found)) return {}

	const { ctc, airduct, extruder } = found.value.device

	return {
		...read(Extruders, extruder, extruderStatus),
		...read(PackedHeater, ctc, ({ info }) => ({
			chamberTemp: currentOf(info.temp),
			chamberTarget: targetOf(info.temp),
		})),
		...read(AirDuct, airduct, (duct) => ({
			...optional("partFan", fanOf(duct, fanParts.part)),
			...optional("leftAuxFan", fanOf(duct, fanParts.leftAux)),
			...optional("rightAuxFan", fanOf(duct, fanParts.rightAux)),
			...optional("exhaustFan", fanOf(duct, fanParts.exhaust)),
		})),
	}
}

const toStatus = (print: Readonly<Record<string, unknown>>): PrinterStatus => ({
	// The printer marks a full report with 0 and one that carries only changes with 1.
	...read(Numeric, print.msg, (msg) => ({ full: msg === 0 })),
	...read(Schema.String, print.gcode_state, (gcodeState) => ({ gcodeState })),
	...read(Schema.String, print.subtask_name, (subtaskName) => ({ subtaskName })),
	...read(Schema.String, print.gcode_file, (gcodeFile) => ({ gcodeFile })),
	...read(Id, print.task_id, (id) => ({ taskId: String(id) })),
	...read(Id, print.job_id, (id) => ({ jobId: String(id) })),
	...read(Id, print.subtask_id, (id) => ({ subtaskId: String(id) })),
	...read(Numeric, print.plate_idx, (plateIndex) => ({ plateIndex })),
	...read(Whole, print.mc_percent, (progress) => ({ progress })),
	...read(Whole, print.mc_remaining_time, (remainingMinutes) => ({ remainingMinutes })),
	...read(Whole, print.layer_num, (layer) => ({ layer })),
	...read(Whole, print.total_layer_num, (totalLayers) => ({ totalLayers })),
	...read(Numeric, print.print_error, (printError) => ({ printError })),
	...read(Numeric, print.fail_reason, (failReason) => ({ failReason })),
	...read(HmsList, print.hms, (hms) => ({ hms })),
	// Seconds since 1970, and zero when the printer has no start time.
	...read(Numeric, print.gcode_start_time, (seconds) =>
		seconds > 0 ? { startTime: new Date(seconds * 1000) } : {},
	),
	...read(Whole, print.stg_cur, (stage) => ({ stage })),
	...read(Numeric, print.nozzle_temper, (nozzleTemp) =>
		nozzleTemp >= nozzleRange.min && nozzleTemp <= nozzleRange.max ? { nozzleTemp } : {},
	),
	...read(Numeric, print.nozzle_target_temper, (nozzleTarget) => ({ nozzleTarget })),
	...read(Numeric, print.bed_temper, (bedTemp) => ({ bedTemp })),
	...read(Numeric, print.bed_target_temper, (bedTarget) => ({ bedTarget })),
	...read(SpeedLevel, print.spd_lvl, (speedLevel) => ({ speedLevel })),
	...read(Numeric, print.home_flag, (flags) => ({
		doorOpen: ((Math.trunc(flags) >> doorBit) & 1) === 1,
	})),
	...deviceStatus(print),
	...read(TrayMapping, print.mapping, (trayMapping) => ({ trayMapping })),
	// The identify_id of every object the printer has skipped in this print, as Studio's DeviceManager reads s_obj.
	...read(SkippedObjects, print.s_obj, (skippedObjects) => ({ skippedObjects })),
})

const toEvent = (print: Readonly<Record<string, unknown>>): Option.Option<PrinterEvent> => {
	if (print.command === "push_status") {
		const ams = decodeTrays(print)
		const fitted = decodeFitted(print)
		const units = decodeAmsUnits(print)

		return Option.some(
			PrinterEvent.Reported({
				status: toStatus(print),
				...(Option.isSome(ams) ? { ams: ams.value } : {}),
				...(Option.isSome(fitted) ? { fitted: fitted.value } : {}),
				...(Option.isSome(units) ? { units: units.value } : {}),
			}),
		)
	}

	// A refused command carries a result other than success.
	const refused = String(print.result ?? "success").toLowerCase() !== "success"

	if (print.command !== "project_file" || refused) return Option.none()

	return Schema.decodeUnknownOption(Schema.NonEmptyString)(print.url).pipe(
		Option.map((fileUrl) => PrinterEvent.PrintRequested({ fileUrl })),
	)
}

// None for a message that says nothing about a print, such as the reply to a command.
export const decodeReport = (payload: string): Option.Option<PrinterEvent> =>
	Schema.decodeUnknownOption(Message)(payload).pipe(
		Option.flatMap((message) => toEvent(message.print)),
	)
