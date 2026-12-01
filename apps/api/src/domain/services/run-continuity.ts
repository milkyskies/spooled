import { Data, Option } from "effect"
import type { PrinterStatus } from "../models/printer-report"

// Whether the reports of a run are known to show one print from its start on.
export type RunContinuity = Data.TaggedEnum<{
	// Every report since the run appeared came over one connection, or a full report has proven the run since.
	Unbroken: object
	// The connection dropped and no full report has shown the run since. The values are the ones the printer gave before the drop.
	Unproven: { readonly taskId: Option.Option<string>; readonly startTime: Option.Option<Date> }
	// The printer may be showing another print.
	Lost: object
}>
export const RunContinuity = Data.taggedEnum<RunContinuity>()

// The printer sends an empty or zero task id for a print that has none.
const taskIdOf = ({ taskId }: PrinterStatus) =>
	Option.fromNullishOr(taskId).pipe(Option.filter((id) => id !== "" && id !== "0"))

const startTimeOf = ({ startTime }: PrinterStatus) =>
	Option.map(Option.fromNullishOr(startTime), (at) => at.getTime())

// Values learned after the first drop may belong to a later print, so a second drop keeps what was held.
export const interrupted = (continuity: RunContinuity, latest: PrinterStatus): RunContinuity =>
	RunContinuity.$match(continuity, {
		Unbroken: () =>
			RunContinuity.Unproven({
				taskId: taskIdOf(latest),
				startTime: Option.fromNullishOr(latest.startTime),
			}),
		Unproven: () => continuity,
		Lost: () => continuity,
	})

type Observation = {
	// The message just received, on its own.
	readonly status: PrinterStatus
	// The progress of the run before this message.
	readonly progress: Option.Option<number>
	readonly phase: "active" | "ended" | "idle" | "unknown"
}

// Only a full report with the same task id, the same start time and no less progress proves that a run is still the one going. Any report that disagrees, or an end seen first, loses it.
export const followContinuity = (
	continuity: RunContinuity,
	{ status, progress, phase }: Observation,
): RunContinuity =>
	RunContinuity.$match(continuity, {
		Unbroken: () => continuity,
		Lost: () => continuity,
		Unproven: (held) => {
			const startTime = Option.map(held.startTime, (at) => at.getTime())
			const fell = Option.exists(
				progress,
				(before) => status.progress !== undefined && status.progress < before,
			)
			const disagrees =
				fell ||
				Option.exists(held.taskId, (id) => status.taskId !== undefined && status.taskId !== id) ||
				Option.exists(startTime, (at) =>
					Option.exists(startTimeOf(status), (reported) => reported !== at),
				)

			if (disagrees || phase === "ended") return RunContinuity.Lost()

			if (status.full !== true || status.gcodeState === undefined) return continuity

			const proven =
				phase === "active" &&
				Option.exists(held.taskId, (id) => status.taskId === id) &&
				Option.exists(startTime, (at) => Option.contains(startTimeOf(status), at)) &&
				(Option.isNone(progress) || status.progress !== undefined)

			return proven ? RunContinuity.Unbroken() : RunContinuity.Lost()
		},
	})
