import {
	Array as Arr,
	Cause,
	DateTime,
	Effect,
	Equal,
	Option,
	Schedule,
	Schema,
	Stream,
} from "effect"
import { blankReading, PrinterReading } from "../../domain/models/live-printer-status"
import { distrusted } from "../../domain/models/plate-at-start"
import type { PlateId } from "../../domain/models/plate-id"
import type { PrintReport } from "../../domain/models/print-report"
import type { PrintSetup } from "../../domain/models/print-setup"
import type { PrinterEvent } from "../../domain/models/printer-report"
import type { RunStart } from "../../domain/models/run-start"
import { PrintEnd, type RunningPrint, RunRecord } from "../../domain/models/running-print"
import type { SlotLoad } from "../../domain/models/slot-load"
import { Name } from "../../domain/models/values"
import { PrintReportRepository } from "../../domain/repositories/print-report-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { completeSetup, printSetup, unknownSetup } from "../../domain/services/current-setup"
import { PrintReportChange, printReportChange } from "../../domain/services/print-report-change"
import { PrintStarts } from "../../domain/services/print-starts"
import {
	linkRun,
	newPrintTracker,
	PrintChange,
	type PrintTracker,
	rememberPlate,
	resumedTracker,
	runToStore,
	trackPrint,
} from "../../domain/services/print-tracker"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { ProblemReading, problemReading } from "../../domain/services/printer-problem"
import { readingOf } from "../../domain/services/printer-reading"
import { type RunLink, startOfRun } from "../../domain/services/run-link"
import { TrayReadings } from "../../domain/services/tray-readings"
import { alertFilamentShort } from "./alert-filament-short"
import { alertPrintEnd } from "./alert-print-end"
import { alertSlotMismatch } from "./alert-slot-mismatch"
import { applyFittedReport } from "./apply-fitted-report"
import { applyTrayReport } from "./apply-tray-report"
import { confirmPrintStart } from "./confirm-print-start"
import { confirmPrinterCommand } from "./confirm-printer-command"
import { noteFailure } from "./failure-log"
import { type FollowedUnits, followUnits, noUnits } from "./follow-ams-units"
import { followPlateClearance } from "./follow-plate-clearance"
import { linkPrintedCodes } from "./link-printed-codes"
import { notePrinterProblem } from "./note-printer-problem"
import { readFitted } from "./read-fitted"
import { readPlateAtStart } from "./read-plate-at-start"
import { settlePrints } from "./settle-prints"
import { writtenSlots } from "./studio-jobs"

// Doubles from one second and then stays at one minute.
const backoff = Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("1 minute")])

// A restart loses at most this much progress.
const progressSaveMs = 60_000

const sameRecord = Schema.toEquivalence(RunRecord)

type Saved = { readonly record: RunRecord; readonly at: Date }

// The end of a run that is not yet stored. The slots are None when they could not be read.
type Ending = {
	readonly run: RunRecord
	readonly setup: PrintSetup
	readonly end: PrintEnd
	readonly slots: Option.Option<ReadonlyArray<SlotLoad>>
	// When the printer last reported the run before the report that ended it.
	readonly heardAt: Option.Option<Date>
}

type Followed = {
	readonly tracker: PrintTracker
	readonly setup: PrintSetup
	// The running print as it was last stored.
	readonly saved: Option.Option<Saved>
	readonly unstored: ReadonlyArray<Ending>
	// When the printer last reported the run.
	readonly heardAt: Option.Option<Date>
	// The printer's error as it was last noted.
	readonly problem: ProblemReading
	readonly units: FollowedUnits
	// The last report of a print on the printer as it is stored.
	readonly printReport: Option.Option<PrintReport>
}

const readSlots = Effect.gen(function* () {
	const slots = yield* PrinterSlotRepository
	const listed = yield* slots.findAll()

	return listed.map(
		({
			slot,
			assignment,
			spoolId,
			filamentKey,
			reportedMaterial,
			reportedColourHex,
		}): SlotLoad => ({
			slot,
			assignment,
			spoolId,
			filamentKey,
			reportedMaterial,
			reportedColourHex,
		}),
	)
})

const noteUnlessInterrupted =
	<A>(doing: string, otherwise: A) =>
	<E, R>(effect: Effect.Effect<A, E, R>) =>
		effect.pipe(
			Effect.catchCauseIf(
				(cause) => !Cause.hasInterrupts(cause),
				(cause) => noteFailure("printer-listener", doing, cause).pipe(Effect.as(otherwise)),
			),
		)

// A print whose setup cannot be read is recorded without one.
const readSetup = readFitted.pipe(
	Effect.map(printSetup),
	noteUnlessInterrupted("read what is fitted", unknownSetup),
)

// The saved codes, the setup of the stored print and its handled first layer commit together, so a restart cannot keep one without the others. A failure is only logged. The next print with the same choice saves the code.
const linkCodes = (run: Option.Option<RunRecord>, setup: PrintSetup) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const running = yield* RunningPrintRepository
		const link = Effect.gen(function* () {
			const completed = completeSetup(setup, yield* linkPrintedCodes)

			if (Option.isSome(run)) {
				yield* running.saveFirstLayer({ run: run.value, setup: completed })
			}

			return completed
		})

		return yield* transactor.run(link)
	}).pipe(noteUnlessInterrupted("save the printer's codes", setup))

// A plate that cannot be read is never charged from. A run spooled started is read by its plate id.
const readPlate = (plateName: string, start: RunStart, plateId: Option.Option<PlateId>) =>
	readPlateAtStart(plateName, start, plateId).pipe(
		noteUnlessInterrupted(
			"read the plate of the print",
			distrusted("spooled could not read the plate when the print started"),
		),
		Effect.annotateLogs({ plate: plateName }),
	)

// The plate is read as its start is reported, ahead of the changes still waiting to be handled.
const rememberStartedPlates = (tracker: PrintTracker, changes: ReadonlyArray<PrintChange>) =>
	Effect.reduce(
		changes.filter(PrintChange.$is("Started")),
		() => tracker,
		(held, { plateName, start }) =>
			readPlate(
				plateName,
				start,
				Option.flatMap(held.run, ({ startLink }) => startLink).pipe(
					Option.flatMap(({ plateId }) => plateId),
				),
			).pipe(Effect.map((plate) => rememberPlate(held, plate))),
	)

// The gap runs from the last report of the run, or from its first sight when no report was heard, to the report that showed its end.
const gapSeconds = (run: RunRecord, heardAt: Option.Option<Date>, endedAt: Date) => {
	const since = Option.getOrElse(heardAt, () => run.firstSeenAt)

	return Math.max(0, Math.round((endedAt.getTime() - since.getTime()) / 1000))
}

const endOf = (change: PrintChange, heardAt: Option.Option<Date>) =>
	PrintChange.$match(change, {
		Started: () => Option.none<Pick<Ending, "run" | "end">>(),
		FirstLayer: () => Option.none(),
		Finished: ({ run, print, heardLate }) => {
			const endGapSeconds = heardLate
				? Option.map(print.finishedAt, (endedAt) => gapSeconds(run, heardAt, endedAt))
				: Option.none()

			return Option.some({
				run,
				end: PrintEnd.cases.Seen.make({ print: { ...print, endGapSeconds } }),
			})
		},
		EndNotSeen: ({ run }) => Option.some({ run, end: PrintEnd.cases.NotSeen.make({}) }),
	})

// The slots are read at once, because a spool swapped after a print ends changes them on its own.
const endingsOf = (
	changes: ReadonlyArray<PrintChange>,
	{ setup, heardAt }: Pick<Followed, "setup" | "heardAt">,
) =>
	Effect.forEach(Arr.getSomes(changes.map((change) => endOf(change, heardAt))), (ended) =>
		readSlots.pipe(
			Effect.asSome,
			noteUnlessInterrupted("read the printer slots", Option.none()),
			Effect.map((slots): Ending => ({ ...ended, setup, slots, heardAt })),
		),
	)

// The end and its alert commit together.
const storeEnd = ({ run, setup, end, slots, heardAt }: Ending) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const transactor = yield* Transactor
		const loaded = yield* Option.match(slots, {
			onNone: () => readSlots,
			onSome: (read) => Effect.succeed(read),
		})

		const save = running.saveEnd({ run, setup, startSlots: loaded }, { end, slots: loaded })

		yield* transactor.run(save.pipe(Effect.andThen(alertPrintEnd({ run, end, heardAt }))))
	})

// Returns the ends that could not be stored, to be tried again at the next report.
const storeEnds = (endings: ReadonlyArray<Ending>) =>
	Effect.forEach(endings, (ending) =>
		storeEnd(ending).pipe(
			Effect.as(Option.none<Ending>()),
			noteUnlessInterrupted("store the end of a print", Option.some(ending)),
			Effect.annotateLogs({ print: JSON.stringify(ending) }),
		),
	).pipe(Effect.map(Arr.getSomes))

const isStale = (saved: Saved, record: RunRecord, now: Date) => {
	const factsChanged = !sameRecord({ ...record, progress: saved.record.progress }, saved.record)
	const progressChanged = !sameRecord(record, saved.record)

	return factsChanged || (progressChanged && now.getTime() - saved.at.getTime() >= progressSaveMs)
}

type Saving = { readonly saved: Option.Option<Saved>; readonly inserted: boolean }

// Writes the running print down, or brings what is stored up to date. A write that fails is tried again at the next report.
const saveRunning = (
	{ tracker, setup, saved }: Pick<Followed, "tracker" | "setup" | "saved">,
	now: Date,
) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const unchanged: Saving = { saved, inserted: false }
		const current = runToStore(tracker)

		if (Option.isNone(current)) return unchanged

		const record = current.value
		const stored = { saved: Option.some({ record, at: now }) }
		const previous = Option.filter(
			saved,
			(last) => last.record.firstSeenAt.getTime() === record.firstSeenAt.getTime(),
		)

		if (Option.isNone(previous)) {
			const insert = readSlots.pipe(
				Effect.flatMap((startSlots) => running.insert({ run: record, setup, startSlots })),
				Effect.tap(() =>
					alertFilamentShort(record).pipe(
						Effect.asVoid,
						noteUnlessInterrupted<void>("alert a filament shortfall", undefined),
					),
				),
				Effect.as<Saving>({ ...stored, inserted: true }),
			)

			return yield* insert.pipe(noteUnlessInterrupted("store the running print", unchanged))
		}

		if (!isStale(previous.value, record, now)) return unchanged

		return yield* running
			.update(record)
			.pipe(
				Effect.as<Saving>({ ...stored, inserted: false }),
				noteUnlessInterrupted("update the running print", unchanged),
			)
	})

// A reading that cannot be noted is tried again at the next report.
const noteProblem = (noted: ProblemReading, reading: ProblemReading) => {
	if (ProblemReading.$is("Unknown")(reading) || Equal.equals(noted, reading)) {
		return Effect.succeed(noted)
	}

	return notePrinterProblem(reading).pipe(
		Effect.as(reading),
		noteUnlessInterrupted("note the printer's error", noted),
	)
}

// A failure is only logged, and the report stored before stays the one compared against, so the next report tries again.
const storePrintReport = (stored: Option.Option<PrintReport>, reading: PrinterReading, now: Date) =>
	Effect.gen(function* () {
		const reports = yield* PrintReportRepository

		return yield* PrintReportChange.$match(printReportChange(stored, reading, now), {
			Keep: () => Effect.succeed(stored),
			Save: ({ report }) => reports.save(report).pipe(Effect.as(Option.some(report))),
			Clear: () => reports.clear().pipe(Effect.as(Option.none<PrintReport>())),
		}).pipe(noteUnlessInterrupted("store the printer's last print report", stored))
	})

const startsRun = (before: PrintTracker, after: PrintTracker) =>
	Option.isSome(after.run) &&
	!Option.exists(before.run, ({ firstSeenAt }) =>
		Option.exists(after.run, (run) => run.firstSeenAt === firstSeenAt),
	)

// The run the printer first reports soon after spooled pressed Send is that start's run, whatever the printer calls the file. A failed link is only logged, and the run is matched by name.
const linkToStart = (tracker: PrintTracker) =>
	Effect.gen(function* () {
		const starts = yield* PrintStarts
		const queue = yield* QueueRepository

		if (Option.isNone(tracker.run)) return tracker

		const { firstSeenAt } = tracker.run.value
		const start = startOfRun(yield* starts.latest, firstSeenAt)

		if (Option.isNone(start)) return tracker

		const entry = yield* queue.findById(start.value.queueEntryId)
		const link: RunLink = {
			startId: start.value.id,
			queueEntryId: start.value.queueEntryId,
			plateId: Option.flatMap(entry, ({ plateId }) => plateId),
			plateName: Name.make(start.value.plateName),
		}
		const linked = linkRun(tracker, link)
		const at = yield* DateTime.nowAsDate
		const saved = yield* starts.linkRun(start.value.id, firstSeenAt, at)

		return Option.isSome(saved) ? linked : tracker
	}).pipe(noteUnlessInterrupted("link the run to the start spooled made", tracker))

// A start reported in the report that linked its run carries the start's plate name.
const withLinkedNames = (tracker: PrintTracker, changes: ReadonlyArray<PrintChange>) =>
	Option.match(
		Option.flatMap(tracker.run, ({ startLink }) => startLink),
		{
			onNone: () => changes,
			onSome: ({ plateName }) =>
				changes.map((change) =>
					PrintChange.$is("Started")(change)
						? PrintChange.Started({ ...change, plateName })
						: change,
				),
		},
	)

// Follows one event and stores what it changed. The setup is read once, as the run appears, so a nozzle changed after the print is not charged to it. The first layer only fills in an item that the read could not trust.
const track = (followed: Followed, event: PrinterEvent) =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor
		const now = yield* DateTime.nowAsDate
		const [stepped, reported] = trackPrint(followed.tracker, event, now)
		const starting = startsRun(followed.tracker, stepped)
		const next = starting ? yield* linkToStart(stepped) : stepped
		const changes = withLinkedNames(next, reported)
		const startSetup = starting ? yield* readSetup : followed.setup
		const tracker = yield* rememberStartedPlates(next, changes)
		const setup = changes.some(PrintChange.$is("FirstLayer"))
			? yield* linkCodes(runToStore(tracker), startSetup)
			: startSetup

		const units = yield* followUnits(followed.units, event, now)

		const reading = new PrinterReading({ ...readingOf(tracker), amsUnits: units.readings })

		yield* monitor.publish(reading)

		const printReport = yield* storePrintReport(followed.printReport, reading, now)
		yield* confirmPrinterCommand(reading)
		yield* confirmPrintStart(reading)
		yield* followPlateClearance(changes).pipe(
			noteUnlessInterrupted<void>("record the plate's state", undefined),
		)

		const endings = [...followed.unstored, ...(yield* endingsOf(changes, followed))]
		const unstored = yield* storeEnds(endings)
		const { saved, inserted } = yield* saveRunning({ tracker, setup, saved: followed.saved }, now)
		const problem = yield* noteProblem(followed.problem, problemReading(tracker))
		const hasWork = inserted || unstored.length < endings.length
		const reportsRun = !tracker.unseen && Option.isSome(runToStore(tracker))
		const heardAt = reportsRun ? Option.some(now) : followed.heardAt

		return [
			{ tracker, setup, saved, unstored, heardAt, problem, units, printReport },
			hasWork ? [now] : [],
		] as const
	})

const abandon = (print: RunningPrint) =>
	storeEnd({
		run: print.run,
		setup: print.setup,
		end: PrintEnd.cases.NotSeen.make({}),
		slots: Option.none(),
		heardAt: Option.some(print.updatedAt),
	})

// Picks up the print that was running when the server last stopped. The printer runs one print at a time, so any older one has ended unseen.
const restore = Effect.gen(function* () {
	const running = yield* RunningPrintRepository
	const printReport = yield* (yield* PrintReportRepository).find()
	const now = yield* DateTime.nowAsDate
	const open = (yield* running.findAll()).filter((print) => Option.isNone(print.ended))

	yield* Effect.forEach(open.slice(0, -1), abandon, { discard: true })

	return Option.match(Arr.last(open), {
		onNone: (): Followed => ({
			tracker: newPrintTracker,
			setup: unknownSetup,
			saved: Option.none(),
			unstored: [],
			heardAt: Option.none(),
			problem: ProblemReading.Unknown(),
			units: noUnits,
			printReport,
		}),
		onSome: ({ run, setup, updatedAt }): Followed => ({
			tracker: resumedTracker(run),
			setup,
			saved: Option.some({ record: run, at: now }),
			unstored: [],
			heardAt: Option.some(updatedAt),
			problem: ProblemReading.Unknown(),
			units: noUnits,
			printReport,
		}),
	})
}).pipe(
	Effect.tapCause((cause) => noteFailure("printer-listener", "read the running print", cause)),
	// A report followed without the stored print would record that print twice, so the listener waits for it.
	Effect.retry(backoff),
)

// The last report's time stays, so a reader can tell how long the printer has been out of reach.
const goOffline = Effect.gen(function* () {
	const monitor = yield* PrinterMonitor
	const { updatedAt, ...last } = yield* monitor.latest
	const { stage, nozzle, bed, chamber, leftNozzle, rightNozzle, doorOpen, fans, speed } = last

	// The details stay, so the card can show them greyed out with the time of the last report.
	yield* monitor.publish(
		blankReading({
			connected: false,
			state: "offline",
			updatedAt,
			details: {
				stage,
				nozzle,
				bed,
				chamber,
				leftNozzle,
				rightNozzle,
				doorOpen,
				fans,
				speed,
				feeds: [],
			},
		}),
	)
})

// A failure is only logged. The stored slots keep their old values, so the next report that describes the tray tries again.
const updateSlots = (event: PrinterEvent) => {
	if (event._tag !== "Reported" || event.ams === undefined) return Effect.void

	const ams = event.ams

	return Effect.gen(function* () {
		yield* TrayReadings.use((readings) =>
			DateTime.nowAsDate.pipe(Effect.flatMap((at) => readings.record(ams, at))),
		)

		return yield* applyTrayReport(ams, yield* writtenSlots)
	}).pipe(
		Effect.flatMap((written) => (written ? alertSlotMismatch : Effect.void)),
		Effect.catchCause((cause) =>
			noteFailure("printer-listener", "update the printer slots", cause),
		),
	)
}

const updateFitted = (event: PrinterEvent) => {
	if (event._tag !== "Reported" || event.fitted === undefined) return Effect.void

	return applyFittedReport(event.fitted).pipe(
		Effect.catchCause((cause) => noteFailure("printer-listener", "update what is fitted", cause)),
	)
}

// Retries that have come due are looked for this often.
const settleInterval = "10 seconds"

// Runs until interrupted, reconnecting whenever the printer is unreachable.
export const followPrinter = Effect.gen(function* () {
	const feed = yield* PrinterFeed
	const settleCalls = (restored: Followed) => {
		const stored = feed.events.pipe(
			Stream.tapError((error) =>
				Effect.logWarning("lost the printer connection").pipe(
					Effect.annotateLogs({ reason: error.reason }),
					Effect.andThen(goOffline),
				),
			),
			// The tracker sits after the retry, so it remembers a running print across reconnects.
			Stream.retry(backoff),
			Stream.tap(updateSlots),
			Stream.tap(updateFitted),
			Stream.mapAccumEffect(() => restored, track),
		)
		const due = Stream.merge(stored, Stream.tick(settleInterval), { haltStrategy: "left" })

		// A server that has just started tries every ended print at once.
		return Stream.make({ everyOne: true }).pipe(
			Stream.concat(due.pipe(Stream.map(() => ({ everyOne: false })))),
		)
	}

	yield* Stream.unwrap(restore.pipe(Effect.map(settleCalls))).pipe(
		// Settling downloads a file, and reports keep arriving while it does. One call runs at a time.
		Stream.buffer({ capacity: "unbounded" }),
		Stream.runForEach((call) =>
			settlePrints(call).pipe(noteUnlessInterrupted<void>("settle the prints", undefined)),
		),
		// A listener that has stopped knows nothing about the printer any more.
		Effect.ensuring(goOffline),
	)
})
