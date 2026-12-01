import { Data, Option } from "effect"
import type { PrinterStatus } from "../models/printer-report"
import { printedPlateName } from "./printed-plate-name"

export type Phase = "active" | "ended" | "idle" | "unknown"

// How well the reports are known to show the run they are followed for.
export type RunContinuity = Data.TaggedEnum<{
	// Every report since the run appeared came over one connection, or a full report has proven the run since.
	Unbroken: object
	// The connection dropped, or spooled restarted, and no report has settled which print this is.
	Unconfirmed: { readonly plateProvable: boolean; readonly endHeard: boolean }
	// The same print, joined again without the proof its plate needs.
	Rejoined: object
}>
export const RunContinuity = Data.taggedEnum<RunContinuity>()

export type Judgement = Data.TaggedEnum<{
	SamePrint: { readonly continuity: RunContinuity }
	OtherPrint: object
}>
export const Judgement = Data.taggedEnum<Judgement>()

// What was learned of the run while it was followed.
export type HeldRun = {
	readonly taskId: Option.Option<string>
	readonly startTime: Option.Option<Date>
	// None until the run has been printing under a plate name, because earlier reports can carry the name of the print before.
	readonly plateName: Option.Option<string>
	readonly progress: Option.Option<number>
}

// The printer sends an empty or zero id for a print that has none.
export const printerIdOf = (id: string | undefined) =>
	Option.fromNullishOr(id).pipe(Option.filter((given) => given !== "" && given !== "0"))

export const taskIdOf = ({ taskId }: PrinterStatus) => printerIdOf(taskId)

type Observation = {
	// The message just received, on its own.
	readonly status: PrinterStatus
	readonly phase: Phase
}

// True when both sides know a value and the two values are equal.
const matches = <A>(held: Option.Option<A>, reported: Option.Option<A>) =>
	Option.exists(held, (value) => Option.contains(reported, value))

const differs = <A>(held: Option.Option<A>, reported: Option.Option<A>) =>
	Option.exists(held, (value) => Option.exists(reported, (other) => other !== value))

const startMillis = (startTime: Option.Option<Date>) => Option.map(startTime, (at) => at.getTime())

const identifiers = (held: HeldRun, status: PrinterStatus) => ({
	taskId: [held.taskId, taskIdOf(status)] as const,
	startTime: [
		startMillis(held.startTime),
		startMillis(Option.fromNullishOr(status.startTime)),
	] as const,
})

const namesAnotherJob = (held: HeldRun, status: PrinterStatus) => {
	const { taskId, startTime } = identifiers(held, status)

	return differs(...taskId) || differs(...startTime)
}

// A cancel can reset the percentage to zero as the print ends, so a zero then is no fall.
const progressFell = (held: HeldRun, { status, phase }: Observation) =>
	Option.exists(
		held.progress,
		(before) =>
			status.progress !== undefined &&
			status.progress < before &&
			!(phase === "ended" && status.progress === 0),
	)

// What one print cannot show after another report of it, whatever the printer calls it.
const contradicts = (endHeard: boolean, held: HeldRun, observation: Observation) =>
	(endHeard && observation.phase === "active") ||
	progressFell(held, observation) ||
	differs(held.plateName, printedPlateName(Option.fromNullishOr(observation.status.subtaskName)))

const same = (continuity: RunContinuity) => Judgement.SamePrint({ continuity })

type Unconfirmed = Extract<RunContinuity, { readonly _tag: "Unconfirmed" }>

// A full report settles the question. It is the same print only if the task id or the start time says so, and its plate is proven only if both do while it is seen still going.
const confirm = (continuity: Unconfirmed, held: HeldRun, observation: Observation): Judgement => {
	const { status, phase } = observation
	const { taskId, startTime } = identifiers(held, status)

	if (!matches(...taskId) && !matches(...startTime)) return Judgement.OtherPrint()

	const proven =
		continuity.plateProvable &&
		phase === "active" &&
		matches(...taskId) &&
		matches(...startTime) &&
		!contradicts(continuity.endHeard, held, observation) &&
		(Option.isNone(held.progress) || status.progress !== undefined)

	return same(proven ? RunContinuity.Unbroken() : RunContinuity.Rejoined())
}

// Decides whether a report still shows the run that is held, so two prints are never merged on a guess.
export const judgeRun = (
	continuity: RunContinuity,
	held: HeldRun,
	observation: Observation,
): Judgement => {
	// Over one connection the printer reports each end, so only another job id or start says that this is another print.
	const followed = () =>
		Option.isSome(held.plateName) && namesAnotherJob(held, observation.status)
			? Judgement.OtherPrint()
			: same(continuity)

	return RunContinuity.$match(continuity, {
		Unbroken: followed,
		Rejoined: followed,
		Unconfirmed: (waiting): Judgement => {
			const { status, phase } = observation
			const sameStart = matches(...identifiers(held, status).startTime)
			// A report with the held start time is never split off, because both prints could be stored under one job id.
			const another =
				namesAnotherJob(held, status) ||
				(!sameStart && contradicts(waiting.endHeard, held, observation))

			if (another) return Judgement.OtherPrint()

			if (status.full === true && status.gcodeState !== undefined) {
				return confirm(waiting, held, observation)
			}

			return same(
				RunContinuity.Unconfirmed({
					plateProvable: waiting.plateProvable,
					endHeard: waiting.endHeard || phase === "ended",
				}),
			)
		},
	})
}

export const interrupted = (continuity: RunContinuity): RunContinuity =>
	RunContinuity.$match(continuity, {
		Unbroken: () => RunContinuity.Unconfirmed({ plateProvable: true, endHeard: false }),
		Rejoined: () => RunContinuity.Unconfirmed({ plateProvable: false, endHeard: false }),
		Unconfirmed: () => continuity,
	})
