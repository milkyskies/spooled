import { Array as Arr, Data, Option } from "effect"
import type { FinishedPrint } from "../models/finished-print"
import { HeldValue } from "../models/held-value"
import { distrusted, type PlateAtStart } from "../models/plate-at-start"
import { PrinterJobId } from "../models/print-job"
import type { SeenFault } from "../models/printer-fault"
import { PrinterEvent, type PrinterStatus } from "../models/printer-report"
import { RunStart } from "../models/run-start"
import type { RunRecord, ShownIds } from "../models/running-print"
import { Name } from "../models/values"
import { ownValue, provisional, shownOwnValue, takeIn, valueIn } from "./held-value"
import { printedPlateName } from "./printed-plate-name"
import { faultsOf } from "./printer-faults"
import {
	interrupted,
	Judgement,
	judgeRun,
	type Phase,
	RunContinuity,
	sameId,
	sameMoment,
	shownIdsOf,
	startTimeBefore,
	taskIdBefore,
} from "./run-continuity"
import type { RunLink } from "./run-link"

// The codes a Bambu printer reports when the user cancels. A cancelled print ends as FAILED like any other.
export const cancelCodes: ReadonlySet<number> = new Set([0x0300400c, 0x0500400e])

const phaseOf = (gcodeState: string | undefined): Phase => {
	switch (gcodeState) {
		case "PREPARE":
		case "SLICING":
		case "RUNNING":
		case "PAUSE":
			return "active"
		case "FINISH":
		case "FAILED":
			return "ended"
		case "IDLE":
			return "idle"
		default:
			return "unknown"
	}
}

// The printer is still getting ready to print.
const isPreparing = ({ gcodeState }: PrinterStatus) =>
	gcodeState === "PREPARE" || gcodeState === "SLICING"

// The id the run's print job will carry. It is settled once the id of the printer in it is confirmed.
type JobName = { readonly id: PrinterJobId; readonly settled: boolean }

type Run = {
	readonly firstSeenAt: Date
	readonly startSeen: boolean
	readonly firstSeenPreparing: boolean
	readonly taskId: HeldValue<string>
	readonly jobId: HeldValue<string>
	readonly subtaskId: HeldValue<string>
	// The start the printer gave, on its own clock.
	readonly startTime: HeldValue<Date>
	// None when spooled did not see what the printer showed before this run.
	readonly shownBefore: Option.Option<ShownIds>
	readonly seenRunning: boolean
	readonly pastFirstLayer: boolean
	// None until the run has been printing under a plate name.
	readonly plateName: Option.Option<string>
	readonly progress: Option.Option<number>
	readonly lastLayer: Option.Option<number>
	readonly layerCount: Option.Option<number>
	readonly trayMapping: Option.Option<ReadonlyArray<number>>
	readonly earlierFailReason: Option.Option<number>
	readonly cancelled: boolean
	readonly fileUrl: Option.Option<string>
	// None until the plate of this run has been reported as started. Until the name is settled it follows what the run holds.
	readonly jobName: Option.Option<JobName>
	// True once this run has been reported as printing its first layer.
	readonly firstLayerAnnounced: boolean
	readonly plate: Option.Option<PlateAtStart>
	readonly continuity: RunContinuity
	// Faults the printer already listed when the run appeared, which are older than the print and are not its reason.
	readonly olderFaults: ReadonlySet<string>
	// The faults listed during the run, oldest first. Kept in memory only, so a restart forgets them.
	readonly faults: ReadonlyArray<SeenFault>
	// The start spooled made for this run. Its plate name stands for the run, whatever the printer calls the file.
	readonly startLink: Option.Option<RunLink>
}

export type PrintTracker = {
	// True from a new connection until its first state report.
	readonly unseen: boolean
	readonly latest: PrinterStatus
	// What the printer showed when it last reported a rest on this connection.
	readonly rest: Option.Option<ShownIds>
	readonly requestedFileUrl: Option.Option<string>
	readonly run: Option.Option<Run>
	// The run the printer last reported as ended, for as long as it keeps reporting that end.
	readonly ended: Option.Option<Run>
	readonly reportedAt: Option.Option<Date>
}

export const newPrintTracker: PrintTracker = {
	unseen: true,
	latest: {},
	rest: Option.none(),
	requestedFileUrl: Option.none(),
	run: Option.none(),
	ended: Option.none(),
	reportedAt: Option.none(),
}

export type PrintChange = Data.TaggedEnum<{
	Started: { readonly plateName: string; readonly start: RunStart }
	// Reported once for a run whose start was seen, so what is fitted then is what the run started on.
	FirstLayer: object
	// heardLate is true for an end first reported after a dropped connection or a restart, which the run's confirmed task id ties to the run.
	Finished: { readonly run: RunRecord; readonly print: FinishedPrint; readonly heardLate: boolean }
	// A run that started under a plate name is gone, and its end was never reported.
	EndNotSeen: { readonly run: RunRecord }
}>
export const PrintChange = Data.taggedEnum<PrintChange>()

type Step = readonly [PrintTracker, ReadonlyArray<PrintChange>]

const isPrinting = ({ gcodeState }: PrinterStatus) =>
	gcodeState === "RUNNING" || gcodeState === "PAUSE"

// A run the printer has not named yet is not told apart by a task id. Over one connection a provisional id is not either, because the run's own can still arrive.
const isSameJob = (run: Run, status: PrinterStatus, unseen: boolean) => {
	const matchesTask = (held: string) =>
		Option.match(shownIdsOf(status).taskId, {
			onNone: () => true,
			onSome: (taskId) => taskId === held,
		})
	const sameTask = HeldValue.$match(run.taskId, {
		Unknown: () => true,
		Provisional: ({ value }) => !unseen || matchesTask(value),
		Confirmed: ({ value }) => matchesTask(value),
	})

	// A linked run's plate name is not what the printer calls it, so only an unlinked run is told apart by name.
	return (
		sameTask &&
		(status.subtaskName === undefined ||
			Option.isSome(run.startLink) ||
			Option.contains(run.plateName, status.subtaskName.trim()))
	)
}

// The status is the message just received, and latest is every field received so far including it.
// A fault stays in the list once it has been listed, because the printer drops it when it is resolved or when the print ends.
const faultsDuring = (run: Run, latest: PrinterStatus): ReadonlyArray<SeenFault> => {
	const known = new Set(run.faults.map(({ key }) => key))
	const fresh = faultsOf(latest)
		.filter(({ key }) => !run.olderFaults.has(key) && !known.has(key))
		.map(({ key, code }) => ({ key, code }))

	return [...run.faults, ...fresh]
}

const observe = (run: Run, status: PrinterStatus, latest: PrinterStatus): Run => {
	// A cancel can reset the percentage to zero as the print ends, so a zero then is ignored.
	const isFinalProgress = phaseOf(latest.gcodeState) === "ended" && (status.progress ?? 0) > 0
	const progress =
		status.progress !== undefined && (isPrinting(latest) || isFinalProgress)
			? Option.some(status.progress)
			: run.progress
	const isRunning = latest.gcodeState === "RUNNING"
	// A layer left over from the print before can come at 0 or 100 percent, so a layer counts only between them.
	const isPastFirstLayer =
		run.pastFirstLayer ||
		(isRunning &&
			(status.layer ?? 0) >= 2 &&
			Option.exists(progress, (percent) => percent > 0 && percent < 100))
	const reported = shownIdsOf(status)
	const intake = { isRunning, isPastFirstLayer }
	const takeId = (held: HeldValue<string>, key: "taskId" | "jobId" | "subtaskId") =>
		takeIn(held, {
			...intake,
			reported: reported[key],
			before: Option.map(run.shownBefore, (shown) => shown[key]),
			same: sameId,
		})
	const layerCount = Option.orElse(
		Option.fromNullishOr(latest.totalLayers).pipe(Option.filter((count) => count > 0)),
		() => run.layerCount,
	)
	// The layer shown before a print begins can be the one the print before ended on, so a layer counts only between 0 and 100 percent.
	const reportedLayer = Option.fromNullishOr(status.layer).pipe(
		Option.filter(
			(layer) =>
				isRunning &&
				layer >= 1 &&
				Option.exists(progress, (percent) => percent > 0 && percent < 100) &&
				Option.match(layerCount, { onNone: () => true, onSome: (count) => layer <= count }),
		),
	)
	const lastLayer = Option.match(reportedLayer, {
		onNone: () => run.lastLayer,
		onSome: (layer) =>
			Option.some(
				Math.max(
					layer,
					Option.getOrElse(run.lastLayer, () => 0),
				),
			),
	})
	// The mapping is kept from early in the print, because an AMS that switches to a backup spool rewrites it.
	const trayMapping = Option.orElse(run.trayMapping, () =>
		isRunning && Option.exists(progress, (percent) => percent >= 1)
			? Option.fromNullishOr(latest.trayMapping)
			: Option.none(),
	)
	// The fail reason of an earlier cancelled print stays in the reports, so only a new one counts.
	const cancelled =
		run.cancelled ||
		cancelCodes.has(status.printError ?? 0) ||
		(cancelCodes.has(status.failReason ?? 0) &&
			!Option.contains(run.earlierFailReason, status.failReason))
	const printedName =
		isPrinting(latest) && Option.isNone(run.startLink)
			? printedPlateName(Option.fromNullishOr(latest.subtaskName))
			: Option.none()

	return rename({
		...run,
		faults: faultsDuring(run, latest),
		taskId: takeId(run.taskId, "taskId"),
		jobId: takeId(run.jobId, "jobId"),
		subtaskId: takeId(run.subtaskId, "subtaskId"),
		startTime: takeIn(run.startTime, {
			...intake,
			reported: reported.startTime,
			before: startTimeBefore(run),
			same: sameMoment,
		}),
		seenRunning: run.seenRunning || isRunning,
		pastFirstLayer: isPastFirstLayer,
		plateName: Option.orElse(printedName, () => run.plateName),
		progress,
		lastLayer,
		layerCount,
		trayMapping,
		cancelled,
	})
}

const plateInFileName = (gcodeFile: string | undefined) =>
	Option.fromNullishOr(gcodeFile?.match(/plate_(\d+)\.gcode$/u)?.[1]).pipe(Option.map(Number))

type StartFacts = Pick<
	RunRecord,
	"firstSeenAt" | "firstSeenPreparing" | "startSeen" | "startTime" | "shownBefore"
>

const runStart = (run: StartFacts): RunStart => {
	if (run.startSeen) return RunStart.Seen({ at: run.firstSeenAt })

	// While a printer prepares, it can still show the start of the print before.
	const given = run.firstSeenPreparing ? shownOwnValue : ownValue

	return given(run.startTime, startTimeBefore(run), sameMoment).pipe(
		Option.filter((startTime) => startTime <= run.firstSeenAt),
		Option.match({
			// A run first seen getting ready has not begun to print, so that moment stands for its start.
			onNone: () =>
				run.firstSeenPreparing ? RunStart.Seen({ at: run.firstSeenAt }) : RunStart.Unknown(),
			onSome: (at) => RunStart.Reported({ at }),
		}),
	)
}

// None when the listener joined a print partway and the printer gives no start time.
export const knownStart = (run: StartFacts): Option.Option<Date> =>
	RunStart.$match(runStart(run), {
		Seen: ({ at }) => Option.some(at),
		Reported: ({ at }) => Option.some(at),
		Unknown: () => Option.none(),
	})

// When the start is unknown, the moment the run was first seen stands for it.
export const startedAtOf = (run: StartFacts) =>
	Option.getOrElse(knownStart(run), () => run.firstSeenAt)

// The printer's task id alone can repeat between prints, so the start second makes the id unique.
const jobNameOf = (run: Run): JobName => {
	const given = Arr.findFirst(
		[
			{ held: run.taskId, before: taskIdBefore(run) },
			{ held: run.jobId, before: Option.map(run.shownBefore, ({ jobId }) => jobId) },
			{ held: run.subtaskId, before: Option.map(run.shownBefore, ({ subtaskId }) => subtaskId) },
		],
		({ held, before }) => Option.isSome(ownValue(held, before, sameId)),
	)
	const reference = given.pipe(
		Option.flatMap(({ held }) => valueIn(held)),
		Option.getOrElse(() => "print"),
	)
	const second = Math.floor(startedAtOf(run).getTime() / 1000)

	return {
		id: PrinterJobId.make(`${reference.trim().slice(0, 100)}-${second}`),
		settled: Option.exists(given, ({ held }) => HeldValue.$is("Confirmed")(held)),
	}
}

const rename = (run: Run): Run =>
	Option.exists(run.jobName, ({ settled }) => !settled)
		? { ...run, jobName: Option.some(jobNameOf(run)) }
		: run

const unproven = distrusted(
	"the printer connection dropped or spooled restarted, and the reports since then do not prove that this is the same print",
)

// A confirmed task id is the run's own, so a report that gives it shows this run and no other.
const isTiedByTaskId = (run: Run, status: PrinterStatus) =>
	HeldValue.$match(run.taskId, {
		Unknown: () => false,
		Provisional: () => false,
		Confirmed: ({ value }) => Option.contains(shownIdsOf(status).taskId, value),
	})

// An end tied to the run by its task id keeps the plate, unless the run had already lost the proof of its plate before the break.
const plateAfterBreak = (before: Option.Option<Run>, run: Run): Option.Option<PlateAtStart> => {
	const provable = Option.exists(before, ({ continuity }) =>
		RunContinuity.$match(continuity, {
			Unbroken: () => true,
			Unconfirmed: ({ plateProvable }) => plateProvable,
			Rejoined: () => false,
		}),
	)

	return provable ? run.plate : Option.some(unproven)
}

// The plate read for a run counts only while the run is known to be the print it was read for.
const provenPlate = (run: Run): Option.Option<PlateAtStart> =>
	RunContinuity.$match(run.continuity, {
		Unbroken: () => run.plate,
		Unconfirmed: () => Option.some(unproven),
		Rejoined: () => Option.some(unproven),
	})

const recordOf = (run: Run): RunRecord => {
	const jobName = Option.getOrElse(run.jobName, () => jobNameOf(run))

	return {
		firstSeenAt: run.firstSeenAt,
		startSeen: run.startSeen,
		firstSeenPreparing: run.firstSeenPreparing,
		printerJobId: jobName.id,
		printerJobSettled: jobName.settled,
		plateName: Option.map(run.plateName, (name) => Name.make(name)),
		taskId: run.taskId,
		jobId: run.jobId,
		subtaskId: run.subtaskId,
		startTime: run.startTime,
		shownBefore: run.shownBefore,
		seenRunning: run.seenRunning,
		pastFirstLayer: run.pastFirstLayer,
		progress: run.progress,
		lastLayer: run.lastLayer,
		layerCount: run.layerCount,
		trayMapping: run.trayMapping,
		earlierFailReason: run.earlierFailReason,
		cancelled: run.cancelled,
		fileUrl: run.fileUrl,
		firstLayerAnnounced: run.firstLayerAnnounced,
		plate: run.plate,
		plateProvable: RunContinuity.$match(run.continuity, {
			Unbroken: () => true,
			Unconfirmed: ({ plateProvable }) => plateProvable,
			Rejoined: () => false,
		}),
		startLink: run.startLink,
	}
}

// A stored run is followed again as after a dropped connection.
const runOf = (record: RunRecord): Run => ({
	firstSeenAt: record.firstSeenAt,
	startSeen: record.startSeen,
	firstSeenPreparing: record.firstSeenPreparing,
	taskId: record.taskId,
	jobId: record.jobId,
	subtaskId: record.subtaskId,
	startTime: record.startTime,
	shownBefore: record.shownBefore,
	seenRunning: record.seenRunning,
	pastFirstLayer: record.pastFirstLayer,
	plateName: record.plateName,
	progress: record.progress,
	lastLayer: record.lastLayer,
	layerCount: record.layerCount,
	trayMapping: record.trayMapping,
	earlierFailReason: record.earlierFailReason,
	cancelled: record.cancelled,
	fileUrl: record.fileUrl,
	jobName: Option.some({ id: record.printerJobId, settled: record.printerJobSettled }),
	firstLayerAnnounced: record.firstLayerAnnounced,
	plate: record.plate,
	continuity: RunContinuity.Unconfirmed({
		plateProvable: record.plateProvable,
		endHeard: false,
	}),
	olderFaults: new Set(),
	faults: [],
	startLink: record.startLink,
})

export const resumedTracker = (record: RunRecord): PrintTracker => ({
	...newPrintTracker,
	run: Option.some(runOf(record)),
})

// True while the reports are known to show this run.
const isFollowed = ({ continuity }: Run) => !RunContinuity.$is("Unconfirmed")(continuity)

// The run as it should be stored now. None until it has started under a plate name, and while it is not known to be the print on the printer.
export const runToStore = ({ run }: PrintTracker): Option.Option<RunRecord> =>
	run.pipe(
		Option.filter((current) => Option.isSome(current.jobName) && isFollowed(current)),
		Option.map(recordOf),
	)

type EndHeard = {
	readonly endedAt: Option.Option<Date>
	readonly heardLate: boolean
	readonly plate: Option.Option<PlateAtStart>
}

const finish = (
	run: Run,
	latest: PrinterStatus,
	{ endedAt, heardLate, plate }: EndHeard,
): PrintChange => {
	const failedOutcome = run.cancelled ? ("cancelled" as const) : ("failed" as const)
	const record = recordOf(run)
	const print: FinishedPrint = {
		printerJobId: record.printerJobId,
		outcome: latest.gcodeState === "FINISH" ? "success" : failedOutcome,
		startedAt: startedAtOf(run),
		startKnown: Option.isSome(knownStart(run)),
		finishedAt: endedAt,
		progress: run.progress,
		lastLayer: run.lastLayer,
		layerCount: run.layerCount,
		trayMapping: Option.orElse(run.trayMapping, () => Option.fromNullishOr(latest.trayMapping)),
		file: {
			url: run.fileUrl,
			gcodeFile: Option.fromNullishOr(latest.gcodeFile),
			subtaskName: Option.fromNullishOr(latest.subtaskName),
			plateIndex: Option.fromNullishOr(latest.plateIndex).pipe(
				Option.orElse(() => plateInFileName(latest.gcodeFile)),
			),
			runFirstSeenAt: Option.some(run.firstSeenAt),
		},
		plate,
		faults: Option.some(run.faults),
		endGapSeconds: Option.none(),
	}

	return PrintChange.Finished({ run: record, print, heardLate })
}

// A run counts as started once it is printing and has a plate name, because the reports before that can still carry the name of the print before.
const announceStart = (tracker: PrintTracker): Step => {
	const starting = Option.filter(
		tracker.run,
		(run) => Option.isNone(run.jobName) && isFollowed(run) && isPrinting(tracker.latest),
	)
	if (Option.isNone(starting)) return [tracker, []]

	const plate = runPlateName({
		startLink: starting.value.startLink,
		plateName: printedPlateName(Option.fromNullishOr(tracker.latest.subtaskName)),
	})

	if (Option.isNone(plate)) return [tracker, []]

	const jobName = Option.some(jobNameOf(starting.value))
	const run = Option.some({ ...starting.value, jobName })
	const start = runStart(starting.value)

	return [{ ...tracker, run }, [PrintChange.Started({ plateName: plate.value, start })]]
}

// The X2D identifies the build plate in its start G-code, and no published source says when the reported plate id changes, so the first layer is the first safe moment.
const announceFirstLayer = (tracker: PrintTracker, status: PrinterStatus): Step => {
	const reaching = Option.filter(
		tracker.run,
		(run) =>
			run.startSeen &&
			// After a dropped connection the layer can belong to a later print, until a full report proves the run.
			RunContinuity.$is("Unbroken")(run.continuity) &&
			!run.firstLayerAnnounced &&
			isPrinting(tracker.latest) &&
			// Only the layer in this message counts, because an earlier print's layer stays among the latest fields.
			(status.layer ?? 0) >= 1,
	)

	if (Option.isNone(reaching)) return [tracker, []]

	const run = Option.some({ ...reaching.value, firstLayerAnnounced: true })

	return [{ ...tracker, run }, [PrintChange.FirstLayer()]]
}

const announce = (tracker: PrintTracker, status: PrinterStatus): Step => {
	const [started, starts] = announceStart(tracker)
	const [layered, layers] = announceFirstLayer(started, status)

	return [layered, [...starts, ...layers]]
}

// Keeps what was read of the plate with the run it was read for. The first answer stands.
export const rememberPlate = (tracker: PrintTracker, plate: PlateAtStart): PrintTracker => ({
	...tracker,
	run: Option.map(tracker.run, (run) => ({
		...run,
		plate: Option.orElse(run.plate, () => Option.some(plate)),
	})),
})

// The run's plate name: the name of the start spooled made for it, else the name the printer reported.
export const runPlateName = (
	run: Pick<RunRecord, "startLink"> & { readonly plateName: Option.Option<string> },
): Option.Option<string> =>
	Option.match(run.startLink, {
		onNone: () => run.plateName,
		onSome: ({ plateName }) => Option.some(plateName),
	})

// Ties the run on the printer to the start spooled made for it, so the run takes the start's plate name.
export const linkRun = (tracker: PrintTracker, link: RunLink): PrintTracker => ({
	...tracker,
	run: Option.map(tracker.run, (run) => ({
		...run,
		startLink: Option.some(link),
		plateName: Option.some(link.plateName),
	})),
})

// A run as it appears, before anything of the report that shows it is taken in. It holds what the printer shows then as provisional, because that can be the print before's.
const appearingRun = (
	{ requestedFileUrl }: PrintTracker,
	latest: PrinterStatus,
	{ firstSeenAt, startSeen, shownBefore }: Pick<Run, "firstSeenAt" | "startSeen" | "shownBefore">,
): Run => {
	const shown = shownIdsOf(latest)

	return {
		firstSeenAt,
		startSeen,
		firstSeenPreparing: isPreparing(latest),
		taskId: provisional(shown.taskId),
		jobId: provisional(shown.jobId),
		subtaskId: provisional(shown.subtaskId),
		startTime: provisional(shown.startTime),
		shownBefore,
		seenRunning: false,
		pastFirstLayer: false,
		plateName: Option.none(),
		progress: Option.none(),
		lastLayer: Option.none(),
		layerCount: Option.none(),
		trayMapping: Option.none(),
		earlierFailReason: Option.fromNullishOr(latest.failReason),
		cancelled: false,
		fileUrl: requestedFileUrl,
		jobName: Option.none(),
		firstLayerAnnounced: false,
		plate: Option.none(),
		continuity: RunContinuity.Unbroken(),
		olderFaults: new Set(faultsOf(latest).map(({ key }) => key)),
		faults: [],
		startLink: Option.none(),
	}
}

// What the printer showed before a run that takes the place of another is what that one held.
const heldBy = (run: Run): ShownIds => ({
	taskId: valueIn(run.taskId),
	jobId: valueIn(run.jobId),
	subtaskId: valueIn(run.subtaskId),
	startTime: valueIn(run.startTime),
})

type Held = {
	// None when no run is held, or when the report showed that the held one is gone.
	readonly run: Option.Option<Run>
	readonly gone: Option.Option<Run>
}

// Whether the held run is still the one the printer shows. An idle printer shows none.
const holdOn = (tracker: PrintTracker, status: PrinterStatus, phase: Phase): Held => {
	if (Option.isNone(tracker.run)) return { run: Option.none(), gone: Option.none() }

	const run = tracker.run.value
	const gone: Held = { run: Option.none(), gone: tracker.run }

	if (phase === "idle") return gone

	// A linked run's plate name is not what the printer calls it, so the name says nothing of which print this is.
	const held = Option.isSome(run.startLink) ? { ...run, plateName: Option.none() } : run

	return Judgement.$match(judgeRun(run.continuity, held, { status, phase }), {
		SamePrint: ({ continuity }): Held => ({
			run: Option.some({ ...run, continuity }),
			gone: Option.none(),
		}),
		OtherPrint: () => gone,
	})
}

// Only a run that started under a plate name was ever stored, so only its disappearance is worth recording.
const endsNotSeen = (gone: Option.Option<Run>) =>
	Option.toArray(gone)
		.filter((run) => Option.isSome(run.jobName))
		.map((run) => PrintChange.EndNotSeen({ run: recordOf(run) }))

const report = (tracker: PrintTracker, status: PrinterStatus, now: Date): Step => {
	const latest = { ...tracker.latest, ...status }
	const reportedAt = Option.some(now)
	const phase = phaseOf(status.gcodeState)
	const atRest = phase === "idle" || phase === "ended"
	const rest = atRest ? Option.some(shownIdsOf(latest)) : tracker.rest
	const received = { ...tracker, latest, rest, reportedAt }
	const held = holdOn(tracker, status, phase)
	const lost = endsNotSeen(held.gone)
	const shownBefore = Option.match(held.gone, {
		onNone: () => tracker.rest,
		onSome: (gone) => Option.some(heldBy(gone)),
	})
	// Before the first state report of a connection, nothing says which print these fields belong to.
	const unseen = tracker.unseen && status.gcodeState === undefined

	// Nothing of a report is taken into a run that is not yet known to be the print it shows.
	if (Option.exists(held.run, (run) => !isFollowed(run))) {
		return [{ ...received, unseen, run: held.run }, lost]
	}

	if (status.gcodeState === undefined) {
		if (unseen) return [{ ...received, run: held.run }, lost]

		// A report that splits the held run off shows another print, which is in the state last reported.
		const replaced = Option.isSome(held.gone) && phaseOf(latest.gcodeState) === "active"
		const shown = replaced
			? Option.some(
					appearingRun(tracker, latest, { firstSeenAt: now, startSeen: false, shownBefore }),
				)
			: held.run
		const run = Option.map(shown, (current) => observe(current, status, latest))
		const requestedFileUrl = replaced ? Option.none() : tracker.requestedFileUrl
		const [next, announced] = announce({ ...received, requestedFileUrl, run }, status)

		return [next, [...lost, ...announced]]
	}

	const startsNow = phase === "active" && Option.isNone(held.run)
	const previousPhase = phaseOf(tracker.latest.gcodeState)
	const fromRest = previousPhase === "idle" || previousPhase === "ended"
	const startSeen = !tracker.unseen && fromRest && Option.isNone(held.gone)
	const started = startsNow
		? Option.some(appearingRun(tracker, latest, { firstSeenAt: now, startSeen, shownBefore }))
		: held.run
	const run = Option.map(started, (current) => observe(current, status, latest))
	const next: PrintTracker = {
		...received,
		unseen: false,
		requestedFileUrl: startsNow ? Option.none() : tracker.requestedFileUrl,
		run: atRest ? Option.none() : run,
		ended:
			phase === "ended"
				? Option.orElse(run, () =>
						Option.filter(tracker.ended, (previous) => isSameJob(previous, status, tracker.unseen)),
					)
				: Option.none(),
	}

	// A print is reported only if it was seen running, so a repeated FINISH or an old one records nothing.
	if (phase !== "ended" || Option.isNone(run)) {
		const [announced, changes] = announce(next, status)

		return [announced, [...lost, ...changes]]
	}

	// The end was watched only if the run was already followed on this connection.
	const watched = !tracker.unseen && Option.exists(tracker.run, isFollowed)

	if (watched) {
		const end = { endedAt: Option.some(now), heardLate: false, plate: provenPlate(run.value) }

		return [next, [...lost, finish(run.value, latest, end)]]
	}

	const tied = Option.exists(held.run, (heldRun) => isTiedByTaskId(heldRun, status))
	const end: EndHeard = tied
		? { endedAt: Option.some(now), heardLate: true, plate: plateAfterBreak(tracker.run, run.value) }
		: { endedAt: Option.none(), heardLate: false, plate: provenPlate(run.value) }

	return [next, [...lost, finish(run.value, latest, end)]]
}

const requestPrint = (tracker: PrintTracker, fileUrl: string): Step => {
	const runLacksFile = Option.exists(tracker.run, (run) => Option.isNone(run.fileUrl))

	if (!runLacksFile) return [{ ...tracker, requestedFileUrl: Option.some(fileUrl) }, []]

	const run = Option.map(tracker.run, (current) => ({ ...current, fileUrl: Option.some(fileUrl) }))

	return [{ ...tracker, run }, []]
}

// The fields that name a print, and what the printer showed at rest, are forgotten, so one print's are never read as the next one's. An error is forgotten too, because it can be cleared while the printer is out of reach.
const reconnect = (tracker: PrintTracker): Step => {
	const { taskId, jobId, subtaskId, subtaskName, startTime, printError, hms, ...latest } =
		tracker.latest
	const run = Option.map(tracker.run, (current) => ({
		...current,
		continuity: interrupted(current.continuity),
	}))

	return [{ ...tracker, unseen: true, latest, rest: Option.none(), run }, []]
}

// Follows the printer's reports and returns what happened to a print with this event.
export const trackPrint = (tracker: PrintTracker, event: PrinterEvent, now: Date): Step =>
	PrinterEvent.$match(event, {
		Connected: () => reconnect(tracker),
		Reported: ({ status }) => report(tracker, status, now),
		PrintRequested: ({ fileUrl }) => requestPrint(tracker, fileUrl),
	})
