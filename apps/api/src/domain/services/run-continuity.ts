import { Data, type Equivalence, Option } from "effect"
import type { HeldValue } from "../models/held-value"
import type { PrinterStatus } from "../models/printer-report"
import type { ShownIds } from "../models/running-print"
import { type Before, isReplacedPrint, ownValue, shownOwnValue, valueIn } from "./held-value"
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
	readonly taskId: HeldValue<string>
	readonly startTime: HeldValue<Date>
	readonly shownBefore: Option.Option<ShownIds>
	readonly seenRunning: boolean
	// None until the run has been printing under a plate name, because earlier reports can carry the name of the print before.
	readonly plateName: Option.Option<string>
	readonly progress: Option.Option<number>
	readonly lastLayer: Option.Option<number>
	readonly layerCount: Option.Option<number>
}

// The printer sends an empty or zero id for a print that has none.
export const printerIdOf = (id: string | undefined) =>
	Option.fromNullishOr(id).pipe(Option.filter((given) => given !== "" && given !== "0"))

export const shownIdsOf = (status: PrinterStatus): ShownIds => ({
	taskId: printerIdOf(status.taskId),
	jobId: printerIdOf(status.jobId),
	subtaskId: printerIdOf(status.subtaskId),
	startTime: Option.fromNullishOr(status.startTime),
})

export const sameId: Equivalence.Equivalence<string> = (first, second) => first === second

export const sameMoment: Equivalence.Equivalence<Date> = (first, second) =>
	first.getTime() === second.getTime()

export const taskIdBefore = ({ shownBefore }: Pick<HeldRun, "shownBefore">): Before<string> =>
	Option.map(shownBefore, ({ taskId }) => taskId)

export const startTimeBefore = ({ shownBefore }: Pick<HeldRun, "shownBefore">): Before<Date> =>
	Option.map(shownBefore, ({ startTime }) => startTime)

type Observation = {
	// The message just received, on its own.
	readonly status: PrinterStatus
	readonly phase: Phase
}

// True when both sides know a value and the two values are equal.
const matches = <A>(
	held: Option.Option<A>,
	reported: Option.Option<A>,
	same: Equivalence.Equivalence<A>,
) => Option.exists(held, (value) => Option.exists(reported, (other) => same(value, other)))

const differs = <A>(
	held: Option.Option<A>,
	reported: Option.Option<A>,
	same: Equivalence.Equivalence<A>,
) => Option.exists(held, (value) => Option.exists(reported, (other) => !same(value, other)))

// After a drop or a restart, a provisional value counts as held just as a confirmed one does.
const compare = (held: HeldRun, status: PrinterStatus) => {
	const reported = shownIdsOf(status)
	const taskId = [valueIn(held.taskId), reported.taskId, sameId] as const
	const startTime = [valueIn(held.startTime), reported.startTime, sameMoment] as const

	return {
		taskMatches: matches(...taskId),
		startMatches: matches(...startTime),
		namesAnotherJob: differs(...taskId) || differs(...startTime),
	}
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

// The layer counter only goes up, and the layer count is fixed by the sliced file. A layer of 0 and a count of 0 mean "not reported", as the tracker reads them.
const layersContradict = (held: HeldRun, { status }: Observation) =>
	Option.exists(
		held.lastLayer,
		(before) => status.layer !== undefined && status.layer >= 1 && status.layer < before,
	) ||
	differs(
		held.layerCount,
		Option.fromNullishOr(status.totalLayers).pipe(Option.filter((count) => count > 0)),
		(first, second) => first === second,
	)

// What one print cannot show after another report of it, whatever the printer calls it.
const contradicts = (endHeard: boolean, held: HeldRun, observation: Observation) =>
	(endHeard && observation.phase === "active") ||
	progressFell(held, observation) ||
	layersContradict(held, observation) ||
	differs(
		held.plateName,
		printedPlateName(Option.fromNullishOr(observation.status.subtaskName)),
		sameId,
	)

const same = (continuity: RunContinuity) => Judgement.SamePrint({ continuity })

type Unconfirmed = Extract<RunContinuity, { readonly _tag: "Unconfirmed" }>

// The printer repeats a finish to every new connection. An end can be the previous print's unless the run was seen running, or an id or start time that is not that print's says otherwise.
const canBeEarlierEnd = (held: HeldRun, { status }: Observation) => {
	const reported = shownIdsOf(status)
	const ownTaskId = shownOwnValue(held.taskId, taskIdBefore(held), sameId)
	const ownStartTime = shownOwnValue(held.startTime, startTimeBefore(held), sameMoment)

	return (
		!held.seenRunning &&
		!matches(ownTaskId, reported.taskId, sameId) &&
		!matches(ownStartTime, reported.startTime, sameMoment)
	)
}

// A full report settles the question. It is the same print only if the task id or the start time says so, and its plate is proven only if both do while it is seen still going.
const confirm = (continuity: Unconfirmed, held: HeldRun, observation: Observation): Judgement => {
	const { status, phase } = observation
	const { taskMatches, startMatches } = compare(held, status)
	// The X2D gives no start time, so the job id alone names its print when neither side has one.
	const startAgrees =
		startMatches ||
		(Option.isNone(valueIn(held.startTime)) && Option.isNone(shownIdsOf(status).startTime))

	if (!taskMatches && !startMatches) return Judgement.OtherPrint()
	if (phase === "ended" && canBeEarlierEnd(held, observation)) return Judgement.OtherPrint()

	const proven =
		continuity.plateProvable &&
		phase === "active" &&
		taskMatches &&
		startAgrees &&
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
	const followed = () => {
		const reported = shownIdsOf(observation.status)
		const replaced =
			isReplacedPrint(held.taskId, reported.taskId, sameId) ||
			isReplacedPrint(held.startTime, reported.startTime, sameMoment)

		return replaced ? Judgement.OtherPrint() : same(continuity)
	}

	return RunContinuity.$match(continuity, {
		Unbroken: followed,
		Rejoined: followed,
		Unconfirmed: (waiting): Judgement => {
			const { status, phase } = observation
			const sameStart = matches(
				ownValue(held.startTime, startTimeBefore(held), sameMoment),
				shownIdsOf(status).startTime,
				sameMoment,
			)
			// A report with the held start time is never split off, because both prints could be stored under one job id.
			const another =
				compare(held, status).namesAnotherJob ||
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
