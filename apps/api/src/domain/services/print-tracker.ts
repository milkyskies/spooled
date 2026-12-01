import { Data, Option } from "effect"
import type { FinishedPrint } from "../models/finished-print"
import { distrusted, type PlateAtStart } from "../models/plate-at-start"
import { PrinterJobId } from "../models/print-job"
import { PrinterEvent, type PrinterStatus } from "../models/printer-report"
import { RunStart } from "../models/run-start"
import type { RunRecord } from "../models/running-print"
import { Name } from "../models/values"
import { printedPlateName } from "./printed-plate-name"
import {
	interrupted,
	Judgement,
	judgeRun,
	type Phase,
	printerIdOf,
	RunContinuity,
	taskIdOf,
} from "./run-continuity"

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

// The id the run's print job will carry, and whether an id of the printer is part of it.
type JobName = { readonly id: PrinterJobId; readonly fromPrinter: boolean }

type Run = {
	readonly firstSeenAt: Date
	readonly startSeen: boolean
	readonly taskId: Option.Option<string>
	readonly jobId: Option.Option<string>
	readonly subtaskId: Option.Option<string>
	// The start the printer gave, on its own clock.
	readonly startTime: Option.Option<Date>
	// None until the run has been printing under a plate name.
	readonly plateName: Option.Option<string>
	readonly progress: Option.Option<number>
	readonly trayMapping: Option.Option<ReadonlyArray<number>>
	readonly earlierFailReason: Option.Option<number>
	readonly cancelled: boolean
	readonly fileUrl: Option.Option<string>
	// Fixed once the plate of this run has been reported as started. A name without an id of the printer is replaced by the first name that has one.
	readonly jobName: Option.Option<JobName>
	// True once this run has been reported as printing its first layer.
	readonly firstLayerAnnounced: boolean
	readonly plate: Option.Option<PlateAtStart>
	readonly continuity: RunContinuity
}

export type PrintTracker = {
	// True from a new connection until its first state report.
	readonly unseen: boolean
	readonly latest: PrinterStatus
	readonly requestedFileUrl: Option.Option<string>
	readonly run: Option.Option<Run>
	// The run the printer last reported as ended, for as long as it keeps reporting that end.
	readonly ended: Option.Option<Run>
	readonly reportedAt: Option.Option<Date>
}

export const newPrintTracker: PrintTracker = {
	unseen: true,
	latest: {},
	requestedFileUrl: Option.none(),
	run: Option.none(),
	ended: Option.none(),
	reportedAt: Option.none(),
}

export type PrintChange = Data.TaggedEnum<{
	Started: { readonly plateName: string; readonly start: RunStart }
	// Reported once for a run whose start was seen, so what is fitted then is what the run started on.
	FirstLayer: object
	Finished: { readonly run: RunRecord; readonly print: FinishedPrint }
	// A run that started under a plate name is gone, and its end was never reported.
	EndNotSeen: { readonly run: RunRecord }
}>
export const PrintChange = Data.taggedEnum<PrintChange>()

type Step = readonly [PrintTracker, ReadonlyArray<PrintChange>]

const isPrinting = ({ gcodeState }: PrinterStatus) =>
	gcodeState === "RUNNING" || gcodeState === "PAUSE"

// A run the printer has not named yet is not told apart by a task id.
const isSameJob = (run: Run, status: PrinterStatus) =>
	Option.match(taskIdOf(status), {
		onNone: () => true,
		onSome: (taskId) => Option.isNone(run.taskId) || Option.contains(run.taskId, taskId),
	}) &&
	(status.subtaskName === undefined || Option.contains(run.plateName, status.subtaskName.trim()))

// The status is the message just received, and latest is every field received so far including it. Only the message names the run, because a kept id or start time can be the print before's.
const observe = (run: Run, status: PrinterStatus, latest: PrinterStatus): Run => {
	// A cancel can reset the percentage to zero as the print ends, so a zero then is ignored.
	const isFinalProgress = phaseOf(latest.gcodeState) === "ended" && (status.progress ?? 0) > 0
	const progress =
		status.progress !== undefined && (isPrinting(latest) || isFinalProgress)
			? Option.some(status.progress)
			: run.progress
	// The mapping is kept from early in the print, because an AMS that switches to a backup spool rewrites it.
	const trayMapping = Option.orElse(run.trayMapping, () =>
		latest.gcodeState === "RUNNING" && Option.exists(progress, (percent) => percent >= 1)
			? Option.fromNullishOr(latest.trayMapping)
			: Option.none(),
	)
	// The fail reason of an earlier cancelled print stays in the reports, so only a new one counts.
	const cancelled =
		run.cancelled ||
		cancelCodes.has(status.printError ?? 0) ||
		(cancelCodes.has(status.failReason ?? 0) &&
			!Option.contains(run.earlierFailReason, status.failReason))
	const printedName = isPrinting(latest)
		? printedPlateName(Option.fromNullishOr(latest.subtaskName))
		: Option.none()

	return rename({
		...run,
		taskId: Option.orElse(taskIdOf(status), () => run.taskId),
		jobId: Option.orElse(printerIdOf(status.jobId), () => run.jobId),
		subtaskId: Option.orElse(printerIdOf(status.subtaskId), () => run.subtaskId),
		startTime: Option.orElse(Option.fromNullishOr(status.startTime), () => run.startTime),
		plateName: Option.orElse(printedName, () => run.plateName),
		progress,
		trayMapping,
		cancelled,
	})
}

const plateInFileName = (gcodeFile: string | undefined) =>
	Option.fromNullishOr(gcodeFile?.match(/plate_(\d+)\.gcode$/u)?.[1]).pipe(Option.map(Number))

type StartFacts = Pick<RunRecord, "firstSeenAt" | "startSeen" | "startTime">

const runStart = (run: StartFacts): RunStart => {
	if (run.startSeen) return RunStart.Seen({ at: run.firstSeenAt })

	return run.startTime.pipe(
		Option.filter((startTime) => startTime <= run.firstSeenAt),
		Option.match({
			onNone: () => RunStart.Unknown(),
			onSome: (at) => RunStart.Reported({ at }),
		}),
	)
}

// None when the listener joined the run partway and the printer gives no start time.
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
	const given = run.taskId.pipe(
		Option.orElse(() => run.jobId),
		Option.orElse(() => run.subtaskId),
	)
	const reference = Option.getOrElse(given, () => "print")
	const second = Math.floor(startedAtOf(run).getTime() / 1000)

	return {
		id: PrinterJobId.make(`${reference.trim().slice(0, 100)}-${second}`),
		fromPrinter: Option.isSome(given),
	}
}

const rename = (run: Run): Run => {
	if (!Option.exists(run.jobName, ({ fromPrinter }) => !fromPrinter)) return run

	const name = jobNameOf(run)

	return name.fromPrinter ? { ...run, jobName: Option.some(name) } : run
}

const unproven = distrusted(
	"the printer connection dropped or spooled restarted, and the reports since then do not prove that this is the same print",
)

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
		printerJobId: jobName.id,
		printerJobNamed: jobName.fromPrinter,
		plateName: Option.map(run.plateName, (name) => Name.make(name)),
		taskId: run.taskId,
		startTime: run.startTime,
		progress: run.progress,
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
	}
}

// A stored run is followed again as after a dropped connection.
const runOf = (record: RunRecord): Run => ({
	firstSeenAt: record.firstSeenAt,
	startSeen: record.startSeen,
	taskId: record.taskId,
	jobId: Option.none(),
	subtaskId: Option.none(),
	startTime: record.startTime,
	plateName: record.plateName,
	progress: record.progress,
	trayMapping: record.trayMapping,
	earlierFailReason: record.earlierFailReason,
	cancelled: record.cancelled,
	fileUrl: record.fileUrl,
	jobName: Option.some({ id: record.printerJobId, fromPrinter: record.printerJobNamed }),
	firstLayerAnnounced: record.firstLayerAnnounced,
	plate: record.plate,
	continuity: RunContinuity.Unconfirmed({
		plateProvable: record.plateProvable,
		endHeard: false,
	}),
})

export const resumedTracker = (record: RunRecord): PrintTracker => ({
	...newPrintTracker,
	run: Option.some(runOf(record)),
})

const isConfirmed = ({ continuity }: Run) => !RunContinuity.$is("Unconfirmed")(continuity)

// The run as it should be stored now. None until it has started under a plate name, and while it is not known to be the print on the printer.
export const runToStore = ({ run }: PrintTracker): Option.Option<RunRecord> =>
	run.pipe(
		Option.filter((current) => Option.isSome(current.jobName) && isConfirmed(current)),
		Option.map(recordOf),
	)

const finish = (run: Run, latest: PrinterStatus, endedAt: Option.Option<Date>): PrintChange => {
	const failedOutcome = run.cancelled ? ("cancelled" as const) : ("failed" as const)
	const record = recordOf(run)
	const print: FinishedPrint = {
		printerJobId: record.printerJobId,
		outcome: latest.gcodeState === "FINISH" ? "success" : failedOutcome,
		startedAt: startedAtOf(run),
		startKnown: Option.isSome(knownStart(run)),
		finishedAt: endedAt,
		progress: run.progress,
		trayMapping: Option.orElse(run.trayMapping, () => Option.fromNullishOr(latest.trayMapping)),
		file: {
			url: run.fileUrl,
			gcodeFile: Option.fromNullishOr(latest.gcodeFile),
			subtaskName: Option.fromNullishOr(latest.subtaskName),
			plateIndex: Option.fromNullishOr(latest.plateIndex).pipe(
				Option.orElse(() => plateInFileName(latest.gcodeFile)),
			),
		},
		plate: provenPlate(run),
	}

	return PrintChange.Finished({ run: record, print })
}

// A run counts as started once it is printing and has a plate name, because the reports before that can still carry the name of the print before.
const announceStart = (tracker: PrintTracker): Step => {
	const starting = Option.filter(
		tracker.run,
		(run) => Option.isNone(run.jobName) && isConfirmed(run) && isPrinting(tracker.latest),
	)
	const plate = printedPlateName(Option.fromNullishOr(tracker.latest.subtaskName))

	if (Option.isNone(starting) || Option.isNone(plate)) return [tracker, []]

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

// A run as it appears, before anything of the report that shows it is taken in.
const appearingRun = (
	{ requestedFileUrl }: PrintTracker,
	latest: PrinterStatus,
	{ firstSeenAt, startSeen }: Pick<Run, "firstSeenAt" | "startSeen">,
): Run => ({
	firstSeenAt,
	startSeen,
	taskId: Option.none(),
	jobId: Option.none(),
	subtaskId: Option.none(),
	startTime: Option.none(),
	plateName: Option.none(),
	progress: Option.none(),
	trayMapping: Option.none(),
	earlierFailReason: Option.fromNullishOr(latest.failReason),
	cancelled: false,
	fileUrl: requestedFileUrl,
	jobName: Option.none(),
	firstLayerAnnounced: false,
	plate: Option.none(),
	continuity: RunContinuity.Unbroken(),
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

	return Judgement.$match(judgeRun(run.continuity, run, { status, phase }), {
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
	const held = holdOn(tracker, status, phase)
	const lost = endsNotSeen(held.gone)
	// Before the first state report of a connection, nothing says which print these fields belong to.
	const unseen = tracker.unseen && status.gcodeState === undefined

	// Nothing of a report is taken into a run that is not yet known to be the print it shows.
	if (Option.exists(held.run, (run) => !isConfirmed(run))) {
		return [{ ...tracker, unseen, latest, run: held.run, reportedAt }, lost]
	}

	if (status.gcodeState === undefined) {
		if (unseen) return [{ ...tracker, latest, run: held.run, reportedAt }, lost]

		// A report that splits the held run off shows another print, which is in the state last reported.
		const replaced = Option.isSome(held.gone) && phaseOf(latest.gcodeState) === "active"
		const shown = replaced
			? Option.some(appearingRun(tracker, latest, { firstSeenAt: now, startSeen: false }))
			: held.run
		const run = Option.map(shown, (current) => observe(current, status, latest))
		const requestedFileUrl = replaced ? Option.none() : tracker.requestedFileUrl
		const [next, announced] = announce(
			{ ...tracker, latest, requestedFileUrl, run, reportedAt },
			status,
		)

		return [next, [...lost, ...announced]]
	}

	const startsNow = phase === "active" && Option.isNone(held.run)
	const previousPhase = phaseOf(tracker.latest.gcodeState)
	const fromRest = previousPhase === "idle" || previousPhase === "ended"
	const startSeen = !tracker.unseen && fromRest && Option.isNone(held.gone)
	const started = startsNow
		? Option.some(appearingRun(tracker, latest, { firstSeenAt: now, startSeen }))
		: held.run
	const run = Option.map(started, (current) => observe(current, status, latest))
	const next: PrintTracker = {
		unseen: false,
		latest,
		requestedFileUrl: startsNow ? Option.none() : tracker.requestedFileUrl,
		run: phase === "idle" || phase === "ended" ? Option.none() : run,
		ended:
			phase === "ended"
				? Option.orElse(run, () =>
						Option.filter(tracker.ended, (previous) => isSameJob(previous, status)),
					)
				: Option.none(),
		reportedAt,
	}

	// A print is reported only if it was seen running, so a repeated FINISH or an old one records nothing.
	if (phase !== "ended" || Option.isNone(run)) {
		const [announced, changes] = announce(next, status)

		return [announced, [...lost, ...changes]]
	}

	// The end was watched only if the run was already followed on this connection.
	const watched = !tracker.unseen && Option.exists(tracker.run, isConfirmed)
	const endedAt = watched ? Option.some(now) : Option.none()

	return [next, [...lost, finish(run.value, latest, endedAt)]]
}

const requestPrint = (tracker: PrintTracker, fileUrl: string): Step => {
	const runLacksFile = Option.exists(tracker.run, (run) => Option.isNone(run.fileUrl))

	if (!runLacksFile) return [{ ...tracker, requestedFileUrl: Option.some(fileUrl) }, []]

	const run = Option.map(tracker.run, (current) => ({ ...current, fileUrl: Option.some(fileUrl) }))

	return [{ ...tracker, run }, []]
}

// The plate name is forgotten, so one print's is never read as the next one's. An error is forgotten too, because it can be cleared while the printer is out of reach.
const reconnect = (tracker: PrintTracker): Step => {
	const { subtaskName, printError, ...latest } = tracker.latest
	const run = Option.map(tracker.run, (current) => ({
		...current,
		continuity: interrupted(current.continuity),
	}))

	return [{ ...tracker, unseen: true, latest, run }, []]
}

// Follows the printer's reports and returns what happened to a print with this event.
export const trackPrint = (tracker: PrintTracker, event: PrinterEvent, now: Date): Step =>
	PrinterEvent.$match(event, {
		Connected: () => reconnect(tracker),
		Reported: ({ status }) => report(tracker, status, now),
		PrintRequested: ({ fileUrl }) => requestPrint(tracker, fileUrl),
	})
