import { Option } from "effect"
import type { FinishedPrint } from "../models/finished-print"
import { PrinterJobId } from "../models/print-job"
import { PrinterEvent, type PrinterStatus } from "../models/printer-report"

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
}

export type PrintTracker = {
	// True from a new connection until its first state report.
	readonly unseen: boolean
	readonly latest: PrinterStatus
	readonly requestedFileUrl: Option.Option<string>
	readonly run: Option.Option<Run>
}

export const newPrintTracker: PrintTracker = {
	unseen: true,
	latest: {},
	requestedFileUrl: Option.none(),
	run: Option.none(),
}

type Step = readonly [PrintTracker, ReadonlyArray<FinishedPrint>]

const isSameJob = (run: Run, status: PrinterStatus) =>
	(status.taskId === undefined || status.taskId === run.job.taskId) &&
	(status.subtaskName === undefined || status.subtaskName === run.job.subtaskName)

// The status is the message just received, and latest is every field received so far including it.
const observe = (run: Run, status: PrinterStatus, latest: PrinterStatus): Run => {
	const isPrinting = latest.gcodeState === "RUNNING" || latest.gcodeState === "PAUSE"
	// A cancel can reset the percentage to zero as the print ends, so a zero then is ignored.
	const isFinalProgress = phaseOf(latest.gcodeState) === "ended" && (status.progress ?? 0) > 0
	const progress =
		status.progress !== undefined && (isPrinting || isFinalProgress)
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

const finish = (run: Run, latest: PrinterStatus, endedAt: Option.Option<Date>): FinishedPrint => {
	const printerStart = Option.fromNullishOr(latest.startTime).pipe(
		Option.filter((startTime) => startTime <= run.firstSeenAt),
	)
	const startedAt = run.startSeen
		? run.firstSeenAt
		: Option.getOrElse(printerStart, () => run.firstSeenAt)
	// The printer's task id alone can repeat between prints, so the start second makes the id unique.
	const printerJobId = PrinterJobId.make(
		`${jobReference(latest).trim().slice(0, 100)}-${Math.floor(startedAt.getTime() / 1000)}`,
	)
	const failedOutcome = run.cancelled ? ("cancelled" as const) : ("failed" as const)

	return {
		printerJobId,
		outcome: latest.gcodeState === "FINISH" ? "success" : failedOutcome,
		startedAt,
		startKnown: run.startSeen || Option.isSome(printerStart),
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
	}
}

const report = (tracker: PrintTracker, status: PrinterStatus, now: Date): Step => {
	const latest = { ...tracker.latest, ...status }

	if (status.gcodeState === undefined) {
		// Before the first state report of a connection, nothing says which print these fields belong to.
		const run = tracker.unseen
			? tracker.run
			: Option.map(tracker.run, (current) => observe(current, status, latest))

		return [{ ...tracker, latest, run }, []]
	}

	const phase = phaseOf(status.gcodeState)
	const held = tracker.unseen
		? Option.filter(tracker.run, (run) => isSameJob(run, status))
		: tracker.run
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
			})
		: held
	const run = Option.map(started, (current) => observe(current, status, latest))
	const next: PrintTracker = {
		unseen: false,
		latest,
		requestedFileUrl: startsNow ? Option.none() : tracker.requestedFileUrl,
		run: phase === "idle" || phase === "ended" ? Option.none() : run,
	}

	// A print is reported only if it was seen running, so a repeated FINISH or an old one records nothing.
	if (phase !== "ended" || Option.isNone(run)) return [next, []]

	const endedAt = tracker.unseen ? Option.none() : Option.some(now)

	return [next, [finish(run.value, latest, endedAt)]]
}

const requestPrint = (tracker: PrintTracker, fileUrl: string): Step => {
	const runLacksFile = Option.exists(tracker.run, (run) => Option.isNone(run.fileUrl))

	if (!runLacksFile) return [{ ...tracker, requestedFileUrl: Option.some(fileUrl) }, []]

	const run = Option.map(tracker.run, (current) => ({ ...current, fileUrl: Option.some(fileUrl) }))

	return [{ ...tracker, run }, []]
}

// Follows the printer's reports and returns each print that ended with this event.
export const trackPrint = (tracker: PrintTracker, event: PrinterEvent, now: Date): Step =>
	PrinterEvent.$match(event, {
		Connected: (): Step => [{ ...tracker, unseen: true }, []],
		Reported: ({ status }) => report(tracker, status, now),
		PrintRequested: ({ fileUrl }) => requestPrint(tracker, fileUrl),
	})
