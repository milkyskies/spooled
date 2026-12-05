import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { ClockTime } from "../models/alert-settings"
import { HeldValue } from "../models/held-value"
import { blankReading, PrinterReading, type PrinterState } from "../models/live-printer-status"
import { PrinterJobId } from "../models/print-job"
import { type PrintReport, printReportOf } from "../models/print-report"
import { QueueEntryId, QueueEntryRecord, type QueueStatus } from "../models/queue-entry"
import type { RunningPrint } from "../models/running-print"
import { Name } from "../models/values"
import { checkEntry } from "./check-queue-entry"
import { unknownSetup } from "./current-setup"
import { printerBusy } from "./printer-busy"
import { estimateQueue } from "./queue-order"
import { runOnPrinter } from "./run-on-printer"

// 23:42 on 3 December in Japan.
const now = new Date("2026-12-03T14:42:00Z")
// 21:32 in Japan, 2 hours 10 minutes before now.
const startedAt = new Date("2026-12-03T12:32:00Z")

const entry = (suffix: string, plateName: string, minutes: number, status: QueueStatus) =>
	new QueueEntryRecord({
		id: QueueEntryId.make(`01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`),
		plateId: Option.none(),
		plateName: Option.some(Name.make(plateName)),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		designSlug: Option.none(),
		label: Option.none(),
		minutes: Option.some(minutes),
		purpose: "stock",
		orderId: Option.none(),
		dueOn: Option.none(),
		priority: 0,
		status,
		printJobId: Option.none(),
		printAnyway: false,
		pinnedPlace: Option.none(),
		pinnedStartAt: Option.none(),
		pinnedVersionId: Option.none(),
		plateWashed: false,
		rightPlateOn: false,
		levelingOn: false,
		firstLayerWatched: false,
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const rainCover = entry("a1", "rain-cover", 169, "printing")
const bellLever = entry("a2", "bell-lever", 60, "queued")

const reading = (
	state: PrinterState,
	remainingMinutes: Option.Option<number>,
	{
		plate = "rain-cover",
		reportedAt = now,
	}: { readonly plate?: string; readonly reportedAt?: Date } = {},
) =>
	new PrinterReading({
		...blankReading({ connected: true, state, updatedAt: Option.some(reportedAt) }),
		plate: Option.some(plate),
		progressPercent: Option.some(66),
		remainingMinutes,
		startedAt: Option.some(startedAt),
	})

const offline = blankReading({ connected: false, state: "offline", updatedAt: Option.some(now) })

const stored = (progress: number, updatedAt: Date): RunningPrint => ({
	run: {
		firstSeenAt: startedAt,
		startSeen: true,
		printerJobId: PrinterJobId.make("job-1"),
		firstSeenPreparing: false,
		printerJobSettled: true,
		plateName: Option.some(Name.make("rain-cover")),
		taskId: HeldValue.Unknown(),
		jobId: HeldValue.Unknown(),
		subtaskId: HeldValue.Unknown(),
		startTime: HeldValue.Unknown(),
		shownBefore: Option.none(),
		seenRunning: true,
		pastFirstLayer: true,
		progress: Option.some(progress),
		lastLayer: Option.none(),
		layerCount: Option.none(),
		trayMapping: Option.none(),
		earlierFailReason: Option.none(),
		cancelled: false,
		fileUrl: Option.none(),
		firstLayerAnnounced: true,
		plate: Option.none(),
		plateProvable: true,
		startLink: Option.none(),
	},
	setup: unknownSetup,
	startSlots: [],
	queueStarted: true,
	ended: Option.none(),
	attempts: 0,
	nextAttemptAt: Option.none(),
	lastError: Option.none(),
	updatedAt,
})

const plan = (
	printer: PrinterReading,
	entries: ReadonlyArray<QueueEntryRecord>,
	{
		running = Option.none(),
		lastPrint = Option.none(),
	}: {
		readonly running?: Option.Option<RunningPrint>
		readonly lastPrint?: Option.Option<PrintReport>
	} = {},
) =>
	estimateQueue({
		entries: entries.map((each) => checkEntry(each, Option.none())),
		now,
		onPrinter: runOnPrinter({ reading: printer, lastPrint, entries, running, now }),
		setup: {
			leftDiameterMm: Option.none(),
			rightDiameterMm: Option.none(),
			bedType: Option.none(),
		},
		warningsFor: () => [],
		versionOf: () => ({ version: Option.none(), modelChanged: false }),
		settings: {
			hours: { start: ClockTime.make("00:00"), end: ClockTime.make("00:00") },
			gapMinutes: 0,
		},
		orderNumbers: new Map(),
	}).entries.map((each) => ({
		plate: Option.getOrThrow(each.plateName),
		from: each.estimatedStartAt.toISOString(),
		to: each.estimatedFinishAt.toISOString(),
		fromLastReport: each.fromLastReport,
	}))

describe("the run on the printer", () => {
	it("runs from its real start to the minutes the printer reports left, and the next plate starts at its end", () => {
		expect(plan(reading("printing", Option.some(50)), [rainCover, bellLever])).toStrictEqual([
			{
				plate: "rain-cover",
				from: "2026-12-03T12:32:00.000Z",
				to: "2026-12-03T15:32:00.000Z",
				fromLastReport: false,
			},
			{
				plate: "bell-lever",
				from: "2026-12-03T15:32:00.000Z",
				to: "2026-12-03T16:32:00.000Z",
				fromLastReport: false,
			},
		])
	})

	it("comes first even when it sorts after a plate due sooner", () => {
		expect(plan(reading("printing", Option.some(50)), [bellLever, rainCover])).toStrictEqual([
			{
				plate: "rain-cover",
				from: "2026-12-03T12:32:00.000Z",
				to: "2026-12-03T15:32:00.000Z",
				fromLastReport: false,
			},
			{
				plate: "bell-lever",
				from: "2026-12-03T15:32:00.000Z",
				to: "2026-12-03T16:32:00.000Z",
				fromLastReport: false,
			},
		])
	})

	it("keeps the paused print's minutes left from now, and marks the times as from the last report", () => {
		expect(plan(reading("paused", Option.some(50)), [rainCover, bellLever])).toStrictEqual([
			{
				plate: "rain-cover",
				from: "2026-12-03T12:32:00.000Z",
				to: "2026-12-03T15:32:00.000Z",
				fromLastReport: true,
			},
			{
				plate: "bell-lever",
				from: "2026-12-03T15:32:00.000Z",
				to: "2026-12-03T16:32:00.000Z",
				fromLastReport: true,
			},
		])
	})

	it("counts the minutes left in the last report from that report while the printer is not reporting", () => {
		// 50 minutes left at 14:30, so the plate ends at 15:20 although the stored progress says otherwise.
		const reportedAt = new Date("2026-12-03T14:30:00Z")

		expect(
			plan(offline, [rainCover, bellLever], {
				lastPrint: printReportOf(reading("printing", Option.some(50), { reportedAt }), now),
				running: Option.some(stored(10, reportedAt)),
			}),
		).toStrictEqual([
			{
				plate: "rain-cover",
				from: "2026-12-03T12:32:00.000Z",
				to: "2026-12-03T15:20:00.000Z",
				fromLastReport: true,
			},
			{
				plate: "bell-lever",
				from: "2026-12-03T15:20:00.000Z",
				to: "2026-12-03T16:20:00.000Z",
				fromLastReport: true,
			},
		])
	})

	it("counts a paused print's last minutes left from now while the printer is not reporting", () => {
		const reportedAt = new Date("2026-12-03T14:00:00Z")

		expect(
			plan(offline, [rainCover, bellLever], {
				lastPrint: printReportOf(reading("paused", Option.some(50), { reportedAt }), now),
			})[0]?.to,
		).toBe("2026-12-03T15:32:00.000Z")
	})

	it("holds the queue for a print started outside it until the printer says it ends", () => {
		const fromStudio = reading("printing", Option.some(50), { plate: "test-cube" })

		expect(plan(fromStudio, [bellLever])).toStrictEqual([
			{
				plate: "bell-lever",
				from: "2026-12-03T15:32:00.000Z",
				to: "2026-12-03T16:32:00.000Z",
				fromLastReport: false,
			},
		])
	})

	it("holds the queue for a print started outside it from the last report while the printer is not reporting", () => {
		const reportedAt = new Date("2026-12-03T14:30:00Z")
		const fromStudio = reading("printing", Option.some(50), { plate: "test-cube", reportedAt })

		expect(plan(offline, [bellLever], { lastPrint: printReportOf(fromStudio, now) })).toStrictEqual(
			[
				{
					plate: "bell-lever",
					from: "2026-12-03T15:20:00.000Z",
					to: "2026-12-03T16:20:00.000Z",
					fromLastReport: true,
				},
			],
		)
	})

	it("counts the rest of the plate from the stored progress when no report gave minutes left", () => {
		// 50 % of 169 minutes is 84.5 minutes left at 14:30, so the plate ends at 15:54:30.
		const lastStored = new Date("2026-12-03T14:30:00Z")

		expect(
			plan(offline, [rainCover, bellLever], { running: Option.some(stored(50, lastStored)) }),
		).toStrictEqual([
			{
				plate: "rain-cover",
				from: "2026-12-03T12:32:00.000Z",
				to: "2026-12-03T15:54:30.000Z",
				fromLastReport: true,
			},
			{
				plate: "bell-lever",
				from: "2026-12-03T15:54:30.000Z",
				to: "2026-12-03T16:54:30.000Z",
				fromLastReport: true,
			},
		])
	})

	it("never ends a silent print before now", () => {
		const longAgo = new Date("2026-12-03T10:00:00Z")

		expect(
			plan(offline, [rainCover, bellLever], { running: Option.some(stored(90, longAgo)) })[0]?.to,
		).toBe(now.toISOString())
	})

	it("starts the queue now when nothing prints, the shorter plate first", () => {
		const queued = entry("a3", "rain-cover", 169, "queued")

		expect(
			plan(blankReading({ connected: true, state: "idle", updatedAt: Option.some(now) }), [
				queued,
				bellLever,
			]),
		).toStrictEqual([
			{
				plate: "bell-lever",
				from: "2026-12-03T14:42:00.000Z",
				to: "2026-12-03T15:42:00.000Z",
				fromLastReport: false,
			},
			{
				plate: "rain-cover",
				from: "2026-12-03T15:42:00.000Z",
				to: "2026-12-03T18:31:00.000Z",
				fromLastReport: false,
			},
		])
	})
})

describe("a print from outside the queue, in the owner's hours", () => {
	// 18:12 in Japan, with 45 minutes left, so the print ends at 18:57.
	const reportedAt = new Date("2026-12-04T09:12:00Z")
	const printing = new PrinterReading({
		...blankReading({ connected: true, state: "printing", updatedAt: Option.some(reportedAt) }),
		plate: Option.some("cable-clips"),
		remainingMinutes: Option.some(45),
		startedAt: Option.some(new Date("2026-12-04T08:00:00Z")),
	})

	it("starts the first queued run the plate gap after the end the busy line names", () => {
		const entries = [bellLever]
		const onPrinter = runOnPrinter({
			reading: printing,
			lastPrint: Option.none(),
			entries,
			running: Option.none(),
			now: reportedAt,
		})
		const [first] = estimateQueue({
			entries: entries.map((each) => checkEntry(each, Option.none())),
			now: reportedAt,
			onPrinter,
			setup: {
				leftDiameterMm: Option.none(),
				rightDiameterMm: Option.none(),
				bedType: Option.none(),
			},
			warningsFor: () => [],
			versionOf: () => ({ version: Option.none(), modelChanged: false }),
			settings: {
				hours: { start: ClockTime.make("10:30"), end: ClockTime.make("23:30") },
				gapMinutes: 15,
			},
			orderNumbers: new Map(),
		}).entries

		expect(Option.map(onPrinter, ({ endsAt }) => endsAt.toISOString())).toStrictEqual(
			Option.some("2026-12-04T09:57:00.000Z"),
		)
		expect(printerBusy(printing)).toStrictEqual(Option.some("Printer busy until 18:57"))
		expect(first?.estimatedStartAt.toISOString()).toBe("2026-12-04T10:12:00.000Z")
	})
})
