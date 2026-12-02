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
