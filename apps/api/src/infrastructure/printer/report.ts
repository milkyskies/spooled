import { Option, Schema } from "effect"
import { PrinterEvent, type PrinterStatus } from "../../domain/models/printer-report"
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

// Fan speeds arrive in steps of 1 to 15, and as a number or as a string.
const fanSteps = 15

// The printer keeps the door in one bit of a status number.
const doorBit = 2 ** 23

const HmsList = Schema.Array(Schema.Struct({ attr: Numeric, code: Numeric }))
const TrayMapping = Schema.NonEmptyArray(Schema.Int)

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

const fanPercent = (steps: number) =>
	Math.min(100, Math.max(0, Math.round((steps / fanSteps) * 100)))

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
	...read(Numeric, print.chamber_temper, (chamberTemp) => ({ chamberTemp })),
	...read(Numeric, print.home_flag, (flags) => ({
		doorOpen: Math.floor(flags / doorBit) % 2 === 1,
	})),
	...read(Numeric, print.cooling_fan_speed, (steps) => ({ partFan: fanPercent(steps) })),
	...read(Numeric, print.big_fan1_speed, (steps) => ({ auxFan: fanPercent(steps) })),
	...read(Numeric, print.big_fan2_speed, (steps) => ({ chamberFan: fanPercent(steps) })),
	...read(TrayMapping, print.mapping, (trayMapping) => ({ trayMapping })),
})

const toEvent = (print: Readonly<Record<string, unknown>>): Option.Option<PrinterEvent> => {
	if (print.command === "push_status") {
		const ams = decodeTrays(print)
		const fitted = decodeFitted(print)

		return Option.some(
			PrinterEvent.Reported({
				status: toStatus(print),
				...(Option.isSome(ams) ? { ams: ams.value } : {}),
				...(Option.isSome(fitted) ? { fitted: fitted.value } : {}),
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

// None for a message that says nothing about a print, such as the reply to a light switch.
export const decodeReport = (payload: string): Option.Option<PrinterEvent> =>
	Schema.decodeUnknownOption(Message)(payload).pipe(
		Option.flatMap((message) => toEvent(message.print)),
	)
