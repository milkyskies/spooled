import { Data, Option } from "effect"
import type { FinishedPrint } from "../models/finished-print"
import { distrusted, type PlateAtStart } from "../models/plate-at-start"
import { PrinterJobId } from "../models/print-job"
import { PrinterEvent, type PrinterStatus } from "../models/printer-report"
import { RunStart } from "../models/run-start"
import { printedPlateName } from "./printed-plate-name"
import { followContinuity, interrupted, RunContinuity } from "./run-continuity"

// The codes a Bambu printer reports when the user cancels. A cancelled print ends as FAILED like any other.
const cancelCodes: ReadonlySet<number> = new Set([0x0300400c, 0x0500400e])

type Phase = "active" | "ended" | "idle" | "unknown"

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

type Run = {
	readonly firstSeenAt: Date
	readonly startSeen: boolean
	readonly job: Pick<PrinterStatus, "taskId" | "subtaskName">
	readonly progress: Option.Option<number>
	readonly trayMapping: Option.Option<ReadonlyArray<number>>
	readonly earlierFailReason: Option.Option<number>
	readonly cancelled: boolean
	readonly fileUrl: Option.Option<string>
	// True once the plate of this run has been reported as started.
	readonly announced: boolean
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
	Finished: { readonly print: FinishedPrint }
}>
export const PrintChange = Data.taggedEnum<PrintChange>()

type Step = readonly [PrintTracker, ReadonlyArray<PrintChange>]

const isPrinting = ({ gcodeState }: PrinterStatus) =>
	gcodeState === "RUNNING" || gcodeState === "PAUSE"

const isSameJob = (run: Run, status: PrinterStatus) =>
	(status.taskId === undefined || status.taskId === run.job.taskId) &&
	(status.subtaskName === undefined || status.subtaskName === run.job.subtaskName)

// The status is the message just received, and latest is every field received so far including it.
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

	return {
		...run,
		job: { ...run.job, ...latest },
		progress,
		trayMapping,
		cancelled,
	}
}

const plateInFileName = (gcodeFile: string | undefined) =>
	Option.fromNullishOr(gcodeFile?.match(/plate_(\d+)\.gcode$/u)?.[1]).pipe(Option.map(Number))

const jobReference = ({ taskId, jobId, subtaskId }: PrinterStatus) =>
	[taskId, jobId, subtaskId].find((id) => id !== undefined && id !== "" && id !== "0") ?? "print"

const runStart = (run: Run, latest: PrinterStatus): RunStart => {
	if (run.startSeen) return RunStart.Seen({ at: run.firstSeenAt })

	return Option.fromNullishOr(latest.startTime).pipe(
		Option.filter((startTime) => startTime <= run.firstSeenAt),
		Option.match({
			onNone: () => RunStart.Unknown(),
			onSome: (at) => RunStart.Reported({ at }),
		}),
	)
}

// None when the listener joined the run partway and the printer gives no start time.
export const knownStart = (run: Run, latest: PrinterStatus): Option.Option<Date> =>
	RunStart.$match(runStart(run, latest), {
		Seen: ({ at }) => Option.some(at),
		Reported: ({ at }) => Option.some(at),
		Unknown: () => Option.none(),
	})

const unproven = distrusted(
	"the printer connection dropped, and the reports since then do not prove that this is the same print",
)

// The plate read for a run counts only while the run is known to be the print it was read for.
const provenPlate = (run: Run): Option.Option<PlateAtStart> =>
	RunContinuity.$match(run.continuity, {
		Unbroken: () => run.plate,
		Unproven: () => Option.some(unproven),
		Lost: () => Option.some(unproven),
	})

const finish = (run: Run, latest: PrinterStatus, endedAt: Option.Option<Date>): FinishedPrint => {
	const start = knownStart(run, latest)
	const startedAt = Option.getOrElse(start, () => run.firstSeenAt)
	// The printer's task id alone can repeat between prints, so the start second makes the id unique.
	const printerJobId = PrinterJobId.make(
		`${jobReference(latest).trim().slice(0, 100)}-${Math.floor(startedAt.getTime() / 1000)}`,
	)
	const failedOutcome = run.cancelled ? ("cancelled" as const) : ("failed" as const)

	return {
		printerJobId,
		outcome: latest.gcodeState === "FINISH" ? "success" : failedOutcome,
		startedAt,
		startKnown: Option.isSome(start),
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
}

// A run counts as started once it is printing and has a plate name, because the reports before that can still carry the name of the print before.
const announceStart = (tracker: PrintTracker): Step => {
	const starting = Option.filter(tracker.run, (run) => !run.announced && isPrinting(tracker.latest))
	const plate = printedPlateName(Option.fromNullishOr(tracker.latest.subtaskName))

	if (Option.isNone(starting) || Option.isNone(plate)) return [tracker, []]

	const run = Option.some({ ...starting.value, announced: true })
	const start = runStart(starting.value, tracker.latest)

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

const report = (tracker: PrintTracker, status: PrinterStatus, now: Date): Step => {
	const latest = { ...tracker.latest, ...status }
	const reportedAt = Option.some(now)
	const phase = phaseOf(status.gcodeState)
	const checked = Option.map(tracker.run, (run) => ({
		...run,
		continuity: followContinuity(run.continuity, { status, progress: run.progress, phase }),
	}))

	if (status.gcodeState === undefined) {
		// Before the first state report of a connection, nothing says which print these fields belong to.
		if (tracker.unseen) return [{ ...tracker, latest, run: checked, reportedAt }, []]

		const run = Option.map(checked, (current) => observe(current, status, latest))

		return announce({ ...tracker, latest, run, reportedAt }, status)
	}

	const held = tracker.unseen ? Option.filter(checked, (run) => isSameJob(run, status)) : checked
	const startsNow = phase === "active" && Option.isNone(held)
	const previousPhase = phaseOf(tracker.latest.gcodeState)
	const started: Option.Option<Run> = startsNow
		? Option.some({
				firstSeenAt: now,
				startSeen: !tracker.unseen && (previousPhase === "idle" || previousPhase === "ended"),
				job: {},
				progress: Option.none(),
				trayMapping: Option.none(),
				earlierFailReason: Option.fromNullishOr(latest.failReason),
				cancelled: false,
				fileUrl: tracker.requestedFileUrl,
				announced: false,
				firstLayerAnnounced: false,
				plate: Option.none(),
				continuity: RunContinuity.Unbroken(),
			})
		: held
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
	if (phase !== "ended" || Option.isNone(run)) return announce(next, status)

	const endedAt = tracker.unseen ? Option.none() : Option.some(now)
	const print = finish(run.value, latest, endedAt)

	return [next, [PrintChange.Finished({ print })]]
}

const requestPrint = (tracker: PrintTracker, fileUrl: string): Step => {
	const runLacksFile = Option.exists(tracker.run, (run) => Option.isNone(run.fileUrl))

	if (!runLacksFile) return [{ ...tracker, requestedFileUrl: Option.some(fileUrl) }, []]

	const run = Option.map(tracker.run, (current) => ({ ...current, fileUrl: Option.some(fileUrl) }))

	return [{ ...tracker, run }, []]
}

const reconnect = (tracker: PrintTracker): Step => {
	const run = Option.map(tracker.run, (current) => ({
		...current,
		continuity: interrupted(current.continuity, tracker.latest),
	}))

	return [{ ...tracker, unseen: true, run }, []]
}

// Follows the printer's reports and returns what happened to a print with this event.
export const trackPrint = (tracker: PrintTracker, event: PrinterEvent, now: Date): Step =>
	PrinterEvent.$match(event, {
		Connected: () => reconnect(tracker),
		Reported: ({ status }) => report(tracker, status, now),
		PrintRequested: ({ fileUrl }) => requestPrint(tracker, fileUrl),
	})
