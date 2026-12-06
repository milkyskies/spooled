import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import {
	DateTime,
	Deferred,
	type Duration,
	Effect,
	Fiber,
	Layer,
	Option,
	Result,
	Stream,
} from "effect"
import { TestClock } from "effect/testing"
import { strToU8, zipSync } from "fflate"
import {
	examplePlate,
	examplePrintJob,
	exampleQueueEntry,
	exampleSpool,
} from "../../application/use-case/example-records"
import { followPrinter } from "../../application/use-case/follow-printer"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import { makeAlertStore, makeAlertsLive } from "../../application/use-case/in-memory-alerts"
import {
	bed,
	makeFittedLive,
	makeFittedStore,
	nozzle,
} from "../../application/use-case/in-memory-fitted"
import { makePlateClearance } from "../../application/use-case/in-memory-plate-clearance"
import {
	NoPlateVersionsLive,
	NoSlicedFilesLive,
} from "../../application/use-case/in-memory-plate-versions"
import { makeUpkeepLive, makeUpkeepStore } from "../../application/use-case/in-memory-upkeep"
import { OUTSIDE_NOTE, recordReportedPrint } from "../../application/use-case/record-print-job"
import { runDueActions } from "../../application/use-case/run-due-actions"
import { Action } from "../../domain/models/action"
import { AlertSettings, defaultAlertSettings } from "../../domain/models/alert-settings"
import type { BedId } from "../../domain/models/bed"
import { DesignId } from "../../domain/models/design"
import { notConfirmed } from "../../domain/models/driver-failure"
import { Filament, FilamentId, Material, StudioFilamentId } from "../../domain/models/filament"
import {
	type FittedBed,
	type FittedNozzle,
	StoredBedPosition,
	StoredNozzlePosition,
} from "../../domain/models/fitted"
import type { PrinterReading } from "../../domain/models/live-printer-status"
import type { NozzleId } from "../../domain/models/nozzle"
import { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import type { PrintJobRecord, PrintPurpose } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintReport } from "../../domain/models/print-report"
import { PrintStart, type PrintStartState } from "../../domain/models/print-start"
import { PrinterEvent } from "../../domain/models/printer-report"
import { ListedPrinterSlot, PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { ProductId } from "../../domain/models/product"
import { QueueEntryId, QueueEntryRecord, type QueueStatus } from "../../domain/models/queue-entry"
import type { RunningPrint } from "../../domain/models/running-print"
import { defaultSettings } from "../../domain/models/settings"
import { Spool, SpoolId } from "../../domain/models/spool"
import {
	FilamentKey,
	Name,
	PositiveGrams,
	ProductLine,
	Sku,
	Slug,
	Yen,
} from "../../domain/models/values"
import { ActionRepository } from "../../domain/repositories/action-repository"
import { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"
import { PrintReportRepository } from "../../domain/repositories/print-report-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import {
	type NewRunningPrint,
	RunningPrintRepository,
} from "../../domain/repositories/running-print-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { TrayProfileRepository } from "../../domain/repositories/tray-profile-repository"
import { unknownSetup } from "../../domain/services/current-setup"
import { describeFitted } from "../../domain/services/describe-fitted"
import { IdGenerator } from "../../domain/services/id-generator"
import { PrintStarts, PrintStartsInMemory } from "../../domain/services/print-starts"
import { PrinterCommandsInMemory } from "../../domain/services/printer-commands"
import { PrinterErrorTextsNone } from "../../domain/services/printer-error-texts"
import { PrinterConnectionLost, PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { productCost } from "../../domain/services/product-cost"
import { readPrintedPlate } from "../../domain/services/slice-info"
import { StudioJobsInMemory } from "../../domain/services/studio-jobs"
import { TrayReadingsLive } from "../../domain/services/tray-readings"
import recordedFitted from "./fixtures/x2d-fitted.json"
import recorded from "./fixtures/x2d-running.json"
import { decodeReport } from "./report"

const whiteId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10")
const supportId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11")

const sliced = zipSync({
	"Metadata/slice_info.config": strToU8(
		readFileSync(new URL("./fixtures/slice_info.config", import.meta.url), "utf8"),
	),
	"Metadata/plate_1.gcode": strToU8("G28\n"),
})

const message = (print: Record<string, unknown>) =>
	Option.getOrThrow(decodeReport(JSON.stringify({ print })))

// A partial report, as the printer sends between full ones.
const delta = (fields: Record<string, unknown>) =>
	message({ command: "push_status", msg: 1, ...fields })

const running = (mapping: ReadonlyArray<number>) => message({ ...recorded.print, mapping })

type Moment = { readonly after: Duration.Input; readonly event: PrinterEvent }

const later = (wait: Duration.Input, event: PrinterEvent): Moment => ({ after: wait, event })

const printStart = (mapping: ReadonlyArray<number>) => [
	later(0, PrinterEvent.Connected()),
	later(0, delta({ gcode_state: "IDLE" })),
	later("1 minute", delta({ gcode_state: "PREPARE", mc_percent: 0 })),
	later("2 minutes", running(mapping)),
]

const finished = delta({ gcode_state: "FINISH", mc_percent: 100 })

const unused = () => Effect.die("not used")

const whiteKey = FilamentKey.make("elegoo-rapid-petg-white")
const supportKey = FilamentKey.make("bambu-support-for-pla")

const filamentKeys = new Map([
	[whiteId, whiteKey],
	[supportId, supportKey],
])

const clipsPlateId = PlateId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b20")

const clipsPlate = examplePlate({
	id: clipsPlateId,
	designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b21"),
	designSlug: Slug.make("cable-clips"),
	name: Name.make("cable-clips"),
	minutes: Option.some(60),
})

const queueEntry = (
	suffix: string,
	priority: number,
	fields: { readonly purpose?: PrintPurpose; readonly status?: QueueStatus } = {},
) =>
	exampleQueueEntry({
		id: QueueEntryId.make(`01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b3${suffix}`),
		plateId: Option.some(clipsPlateId),
		plateName: Option.some(clipsPlate.name),
		designSlug: Option.some(clipsPlate.designSlug),
		minutes: Option.some(60),
		priority,
		...fields,
	})

const clipId = ProductId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b22")

const earlierSuccess = examplePrintJob({
	id: PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b23"),
	designId: Option.some(clipsPlate.designId),
	designSlug: Option.some(clipsPlate.designSlug),
	filaments: [
		{
			spoolId: whiteId,
			filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
			grams: PositiveGrams.make(100),
			spoolPriceYen: Yen.make(1000),
			spoolNetGrams: PositiveGrams.make(1000),
		},
	],
	outputs: [{ productId: clipId, productSku: Sku.make("CLIP"), quantity: 1 }],
})

// A file problem is why the sliced file cannot be read. Without one the fixture is read.
const makeStore = (fileProblem: Option.Option<string> = Option.none()) => {
	const spool = (id: SpoolId) =>
		exampleSpool({ id, filamentId: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12") })

	const jobs: Array<PrintJobRecord> = []
	const slots = new Map(
		[slot("ams1-3", whiteId), slot("external", supportId)].map((stored) => [stored.slot, stored]),
	)

	const plates: Array<PlateRecord> = []
	const filaments: Array<Filament> = []
	const queue: Array<QueueEntryRecord> = []
	const waitingActions: Array<Action> = []
	const readings: Array<PrinterReading> = []
	const runningPrints = new Map<number, RunningPrint>()
	const questions = new Map<string, string>()

	return {
		questions,
		spools: new Map([whiteId, supportId].map((id) => [id, spool(id)])),
		slots,
		jobs,
		plates,
		queue,
		waitingActions,
		readings,
		runningPrints,
		fitted: makeFittedStore(),
		alerts: makeAlertStore(),
		fileProblem,
		// The sliced file the printer holds.
		archive: sliced,
		filaments,
		platesUnreadable: false,
		printReport: { current: Option.none<PrintReport>() },
	}
}

const slot = (name: string, spoolId: SpoolId) =>
	new PrinterSlot({
		slot: SlotName.make(name),
		spoolId: Option.some(spoolId),
		reportedMaterial: Option.none(),
		reportedColourHex: Option.none(),
		reportedPresetId: Option.none(),
		reportedAt: Option.none(),
		emptySince: Option.none(),
		assignment: "manual",
		candidateSpoolIds: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const unsettled = (print: NewRunningPrint, updatedAt: Date): RunningPrint => ({
	...print,
	queueStarted: false,
	ended: Option.none(),
	attempts: 0,
	nextAttemptAt: Option.none(),
	lastError: Option.none(),
	updatedAt,
})

const inMemoryRunningPrints = (stored: Map<number, RunningPrint>) => {
	const change = (firstSeenAt: Date, changed: (print: RunningPrint) => RunningPrint) =>
		Effect.sync(() => {
			const print = stored.get(firstSeenAt.getTime())

			if (print !== undefined) stored.set(firstSeenAt.getTime(), changed(print))
		})

	return Layer.succeed(RunningPrintRepository, {
		findAll: () =>
			Effect.sync(() =>
				[...stored].toSorted(([first], [second]) => first - second).map(([, print]) => print),
			),
		insert: (print) =>
			DateTime.nowAsDate.pipe(
				Effect.flatMap((now) =>
					Effect.sync(() => {
						const key = print.run.firstSeenAt.getTime()

						if (!stored.has(key)) stored.set(key, unsettled(print, now))
					}),
				),
			),
		update: (run) =>
			DateTime.nowAsDate.pipe(
				Effect.flatMap((updatedAt) =>
					change(run.firstSeenAt, (print) =>
						Option.isSome(print.ended) ? print : { ...print, run, updatedAt },
					),
				),
			),
		saveFirstLayer: ({ run, setup }) =>
			change(run.firstSeenAt, (print) =>
				Option.isSome(print.ended) ? print : { ...print, run, setup },
			),
		saveEnd: (print, ended) =>
			DateTime.nowAsDate.pipe(
				Effect.flatMap((now) =>
					Effect.sync(() => {
						const key = print.run.firstSeenAt.getTime()
						const held = stored.get(key) ?? { ...unsettled(print, now), queueStarted: true }

						if (Option.isNone(held.ended)) {
							stored.set(key, { ...held, run: print.run, ended: Option.some(ended) })
						}
					}),
				),
			),
		markQueueStarted: (firstSeenAt) =>
			change(firstSeenAt, (print) => ({ ...print, queueStarted: true })),
		recordFailure: (firstSeenAt, failure) =>
			change(firstSeenAt, (print) => ({
				...print,
				...failure,
				lastError: Option.some(failure.lastError),
			})),
		remove: (firstSeenAt) => Effect.sync(() => void stored.delete(firstSeenAt.getTime())),
	})
}

const recordingMonitor = (readings: Array<PrinterReading>) =>
	Layer.effect(
		PrinterMonitor,
		Effect.gen(function* () {
			const monitor = yield* PrinterMonitor

			return PrinterMonitor.of({
				latest: monitor.latest,
				publish: (reading) =>
					Effect.sync(() => readings.push(reading)).pipe(Effect.andThen(monitor.publish(reading))),
			})
		}),
	).pipe(Layer.provide(PrinterMonitorLive))

const inMemoryActions = (waiting: Array<Action>) => {
	const saved = new Set<string>()

	return Layer.succeed(ActionRepository, {
		saveEvent: (event, actions) =>
			Effect.sync(() => {
				if (saved.has(event.key)) return false

				saved.add(event.key)
				waiting.push(
					...actions.map(
						(action) =>
							new Action({
								...action,
								eventId: event.id,
								state: "waiting",
								attempts: 0,
								nextAttemptAt: Option.none(),
								lastError: Option.none(),
								result: Option.none(),
								createdAt: event.occurredAt,
								updatedAt: event.occurredAt,
							}),
					),
				)

				return true
			}),
		claimDue: () => Effect.sync(() => waiting.splice(0)),
		finish: () => Effect.void,
		findAll: unused,
		findById: unused,
		reopen: unused,
		cancel: unused,
		printIsOver: () => Effect.succeed(false),
		findEvents: unused,
	})
}

const makeTestLive = (
	store: ReturnType<typeof makeStore>,
	feed: Stream.Stream<PrinterEvent, PrinterConnectionLost>,
	starts: Layer.Layer<PrintStarts> = PrintStartsInMemory,
) => {
	let nextId = 0

	return Layer.mergeAll(
		inMemoryRunningPrints(store.runningPrints),
		Layer.succeed(PrintReportRepository, {
			find: () => Effect.sync(() => store.printReport.current),
			save: (report) =>
				Effect.sync(() => {
					store.printReport.current = Option.some(report)
				}),
			clear: () =>
				Effect.sync(() => {
					store.printReport.current = Option.none()
				}),
		}),
		makeFittedLive(store.fitted),
		makeAlertsLive(store.alerts),
		makeUpkeepLive(makeUpkeepStore()),
		PrinterErrorTextsNone,
		Layer.succeed(PrinterFeed, { events: feed }),
		recordingMonitor(store.readings),
		PrinterCommandsInMemory,
		StudioJobsInMemory,
		TrayReadingsLive,
		starts,
		Layer.unwrap(makePlateClearance.pipe(Effect.map(({ live }) => live))),
		Layer.succeed(PrinterFiles, {
			slicedLayers: () =>
				Effect.fail(new SliceUnavailable({ kind: "unread", reason: "this test has no G-code" })),
			slicedFilaments: (file) =>
				Option.match(store.fileProblem, {
					onNone: () => readPrintedPlate("/clip.gcode.3mf", store.archive, file.plateIndex),
					onSome: (reason): ReturnType<typeof readPrintedPlate> =>
						Result.fail(new SliceUnavailable({ kind: "unread", reason })),
				}).pipe(
					Result.match({
						onFailure: (unavailable) => Effect.fail(unavailable),
						onSuccess: (plate) =>
							Effect.succeed({ filaments: plate.filaments, keptFile: Option.none() }),
					}),
				),
		}),
		Layer.succeed(PrinterSlotRepository, {
			findAll: () =>
				Effect.sync(() =>
					Array.from(
						store.slots.values(),
						(stored) =>
							new ListedPrinterSlot({
								...stored,
								filamentKey: Option.flatMapNullishOr(stored.spoolId, (id) => filamentKeys.get(id)),
							}),
					),
				),
			unload: unused,
			put: unused,
			save: (state) =>
				Effect.flatMap(DateTime.nowAsDate, (updatedAt) =>
					Effect.sync(() => {
						store.slots.set(
							state.slot,
							new PrinterSlot({ ...state, createdAt: new Date(0), updatedAt }),
						)
					}),
				),
		}),
		Layer.succeed(FilamentRepository, {
			findAll: () => Effect.sync(() => store.filaments),
			findByKey: unused,
			findByStudioId: unused,
			update: unused,
			insert: unused,
		}),
		Layer.succeed(TrayProfileRepository, {
			find: () => Effect.succeed(Option.none()),
			save: unused,
		}),
		Layer.succeed(IdGenerator, {
			nextId: () =>
				Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-${String(++nextId).padStart(12, "0")}`),
		}),
		Layer.succeed(PrintQuestionRepository, {
			insert: (printJobId, token) =>
				Effect.sync(() => {
					store.questions.set(printJobId, token)
				}),
			find: unused,
			findForUpdate: unused,
			tokenOf: (printJobId) =>
				Effect.sync(() => Option.fromNullishOr(store.questions.get(printJobId))),
			findOpen: unused,
			answer: unused,
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		inMemoryActions(store.waitingActions),
		Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
		Layer.succeed(StockRepository, {
			findMovements: unused,
			findStock: unused,
			insert: () => Effect.void,
		}),
		Layer.succeed(DesignRepository, {
			findAll: unused,
			findBySlug: unused,
			insert: unused,
			update: unused,
		}),
		NoPlateVersionsLive,
		NoSlicedFilesLive,
		Layer.succeed(PlateRepository, {
			findAll: () =>
				Effect.suspend(() =>
					store.platesUnreadable
						? Effect.fail(new DbError({ cause: "gone" }))
						: Effect.succeed(store.plates),
				),
			findById: (id) =>
				Effect.sync(() => Option.fromNullishOr(store.plates.find((plate) => plate.id === id))),
			insert: unused,
			update: unused,
			remove: unused,
			hasPrintJobs: unused,
			hasQueueEntries: unused,
		}),
		Layer.succeed(QueueRepository, {
			lock: () => Effect.void,
			findActive: () =>
				Effect.sync(() =>
					store.queue.filter((entry) => entry.status === "queued" || entry.status === "printing"),
				),
			findById: (id) =>
				Effect.sync(() => Option.fromNullishOr(store.queue.find((entry) => entry.id === id))),
			findRuns: unused,
			findLastPurposes: () => Effect.succeed(new Map()),
			insert: unused,
			update: (id, patch) =>
				Effect.sync(() => {
					const index = store.queue.findIndex((entry) => entry.id === id)
					const current = store.queue[index]

					if (current === undefined) return

					store.queue[index] = new QueueEntryRecord({
						...current,
						status: patch.status ?? current.status,
						printJobId: patch.printJobId ?? current.printJobId,
					})
				}),
		}),
		Layer.succeed(OrderRepository, {
			findAll: () => Effect.succeed([]),
			findById: unused,
			findByPlatformOrderId: unused,
			findForUpdate: unused,
			insert: unused,
			update: unused,
			insertShipment: unused,
		}),
		Layer.succeed(ProductRepository, {
			findAll: unused,
			findBySku: unused,
			insert: unused,
			setStockTarget: unused,
			update: unused,
		}),
		Layer.succeed(SpoolRepository, {
			findById: () => Effect.die("not used"),
			findAll: () => Effect.succeed([]),
			insert: unused,
			findForUpdate: (id) => Effect.sync(() => Option.fromNullishOr(store.spools.get(id))),
			update: (id, patch) =>
				Effect.sync(() => {
					const current = store.spools.get(id)

					if (current === undefined) return Option.none()

					const updated = new Spool({
						...current,
						lastDriedOn: patch.lastDriedOn ?? current.lastDriedOn,
					})
					store.spools.set(id, updated)

					return Option.some(updated)
				}),
			changeGrams: (id, change) =>
				Effect.sync(() => {
					const current = store.spools.get(id)

					if (current === undefined) return Option.none()

					const updated = new Spool({ ...current, remainingGrams: change.toGrams })
					store.spools.set(id, updated)

					return Option.some(updated)
				}),
			findChanges: () => Effect.die("not used"),
		}),
		Layer.succeed(RunFileRepository, {
			find: () => Effect.succeedNone,
			saveFetched: unused,
			saveFailure: unused,
		}),
		Layer.succeed(PrintJobRepository, {
			findForUpdate: unused,
			update: unused,
			countPlateRuns: unused,
			findAll: unused,
			findById: (id) =>
				Effect.sync(() => Option.fromNullishOr(store.jobs.find((job) => job.id === id))),
			findByPrinterJobId: (printerJobId) =>
				Effect.sync(() =>
					Option.fromNullishOr(
						store.jobs.find((job) => Option.contains(job.printerJobId, printerJobId)),
					),
				),
			insert: (job, filaments) =>
				Effect.sync(() => {
					store.jobs.push(
						examplePrintJob({
							...job,
							filaments: filaments.map((filament) => ({
								...filament,
								filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
								spoolPriceYen: Yen.make(2400),
								spoolNetGrams: PositiveGrams.make(1000),
							})),
						}),
					)

					return true
				}),
		}),
	)
}

const replay = (moments: ReadonlyArray<Moment>) =>
	Stream.fromIterable(moments).pipe(
		Stream.rechunk(1),
		Stream.mapEffect((moment) => TestClock.adjust(moment.after).pipe(Effect.as(moment.event))),
	)

const follow = (moments: ReadonlyArray<Moment>, store = makeStore()) =>
	followPrinter.pipe(Effect.provide(makeTestLive(store, replay(moments))), Effect.as(store))

const gramsBySpool = (job: PrintJobRecord | undefined) =>
	Object.fromEntries(job?.filaments.map((used) => [used.spoolId, used.grams]) ?? [])

// Tray code 2 is AMS slot ams1-3, and 65280 is the external holder.
const bothMapped = [2, 65280]

describe("printer listener", () => {
	it.effect("records a finished print once, with the sliced grams charged to each spool", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("30 minutes", delta({ mc_percent: 60 })),
				// The AMS switching to a backup tray rewrites the mapping, which must not move the charge.
				later("1 minute", delta({ mapping: [3, 65280] })),
				later("29 minutes", finished),
				later("1 second", finished),
				later("1 second", message({ ...recorded.print, gcode_state: "FINISH" })),
			])
			const [job] = store.jobs

			expect(store.jobs).toHaveLength(1)
			expect(job).toMatchObject({
				outcome: "success",
				source: "printer",
				purpose: "stock",
				plate: Option.some("cable-clips"),
				startedAt: new Date("1970-01-01T00:01:00Z"),
				finishedAt: Option.some(new Date("1970-01-01T01:03:00Z")),
				minutes: Option.some(62),
				printerJobId: Option.some("2906-60"),
				// No plate in this store has the name, so the print counts as one started outside spooled.
				needsReview: true,
				reviewNote: Option.some(OUTSIDE_NOTE),
				gramsEstimate: Option.none(),
			})
			expect(gramsBySpool(job)).toEqual({ [whiteId]: 37.28, [supportId]: 8.39 })
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(962.72)
			expect(store.spools.get(supportId)?.remainingGrams).toBe(991.61)
		}),
	)

	it.effect("adds up two filaments that came from one tray", () =>
		Effect.gen(function* () {
			const store = yield* follow([...printStart([2, 2]), later("1 hour", finished)])

			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 45.67 })
		}),
	)

	// The recorded X2D mapping takes its second filament from an AMS HT, whose slot holds no spool here.
	it.effect("flags a filament from an empty slot for review and charges the rest", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(recorded.print.mapping),
				later("1 hour", finished),
			])
			const [job] = store.jobs

			expect(job?.needsReview).toBe(true)
			expect(Option.getOrThrow(job?.reviewNote ?? Option.none())).toContain(
				"Filament 2 (PLA-S #C0C0C0, 8.39 g) came from amsht1-1, which has no spool loaded.",
			)
			expect(gramsBySpool(job)).toEqual({ [whiteId]: 37.28 })
			expect(store.spools.get(supportId)?.remainingGrams).toBe(1000)
		}),
	)

	it.effect("flags a print from a slot that is still waiting for an answer", () =>
		Effect.gen(function* () {
			const tray = { id: "2", tray_type: "PETG", tray_color: "FF0000FF", tray_info_idx: "GFG99" }
			const store = yield* follow([
				later(0, PrinterEvent.Connected()),
				later(0, delta({ gcode_state: "IDLE", ams: { ams: [{ id: "0", tray: [tray] }] } })),
				later("1 minute", delta({ gcode_state: "PREPARE", mc_percent: 0 })),
				later("2 minutes", running(bothMapped)),
				// The slot already held a spool, so its first report keeps it, and a changed colour asks.
				later(
					"1 second",
					delta({ ams: { ams: [{ id: "0", tray: [{ id: "2", tray_color: "00FF00FF" }] }] } }),
				),
				later("1 hour", finished),
			])
			const [job] = store.jobs

			expect(job?.needsReview).toBe(true)
			expect(Option.getOrThrow(job?.reviewNote ?? Option.none())).toContain(
				"came from ams1-3, which is waiting for someone to say which spool it holds.",
			)
			expect(gramsBySpool(job)).toEqual({ [supportId]: 8.39 })
		}),
	)

	it.effect("estimates the grams of a failed print from the layers it reached", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("20 minutes", delta({ mc_percent: 40, layer_num: 99 })),
				later("1 minute", delta({ gcode_state: "FAILED", print_error: 117473283 })),
			])
			const [job] = store.jobs

			expect(job?.outcome).toBe("failed")
			expect(job?.needsReview).toBe(true)
			expect(job?.gramsEstimate).toEqual(Option.some("layer-count"))
			expect(noteOf(job)).toContain("layer 99 of 248")
			expect(gramsBySpool(job)).toEqual({ [whiteId]: 14.88, [supportId]: 3.35 })
		}),
	)

	// The cancel code is reported only briefly, and the progress can fall back to zero as the print ends.
	it.effect("records a cancelled print as cancelled, keeping the progress it reached", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("20 minutes", delta({ mc_percent: 50, layer_num: 124 })),
				later("1 minute", delta({ print_error: 50348044 })),
				later("1 second", delta({ print_error: 0 })),
				later("1 second", delta({ gcode_state: "FAILED", mc_percent: 0 })),
			])

			expect(store.jobs[0]?.outcome).toBe("cancelled")
			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 18.64, [supportId]: 4.2 })
		}),
	)

	it.effect("keeps a live status that moves through the print and drops it afterwards", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("30 minutes", delta({ mc_percent: 60, mc_remaining_time: 25, layer_num: 150 })),
				later("1 minute", delta({ gcode_state: "PAUSE" })),
				later("29 minutes", delta({ gcode_state: "FINISH", mc_percent: 100, layer_num: 248 })),
			])
			const [connected, idle, preparing, started, partway, paused, done, stopped] = store.readings

			expect(connected).toMatchObject({ connected: true, state: "offline" })
			expect(idle).toMatchObject({ state: "idle", plate: Option.none() })
			expect(preparing?.state).toBe("printing")
			expect(started).toMatchObject({
				state: "printing",
				plate: Option.some("cable-clips"),
				progressPercent: Option.some(2),
				remainingMinutes: Option.some(372),
				layer: Option.some(1),
				totalLayers: Option.some(248),
				startedAt: Option.some(new Date("1970-01-01T00:01:00Z")),
			})
			expect(partway).toMatchObject({
				progressPercent: Option.some(60),
				remainingMinutes: Option.some(25),
				layer: Option.some(150),
				totalLayers: Option.some(248),
				updatedAt: Option.some(new Date("1970-01-01T00:33:00Z")),
			})
			expect(paused?.state).toBe("paused")
			expect(done).toMatchObject({
				state: "finished",
				progressPercent: Option.some(100),
				layer: Option.some(248),
				startedAt: Option.some(new Date("1970-01-01T00:01:00Z")),
			})
			// The listener stopping leaves only the time of the last report.
			expect(stopped).toMatchObject({
				connected: false,
				state: "offline",
				plate: Option.none(),
				updatedAt: done?.updatedAt,
			})
		}),
	)

	it.effect("reads offline while the connection is down", () =>
		Effect.gen(function* () {
			const store = makeStore()
			const dropped = Stream.make(
				PrinterEvent.Connected(),
				delta({ gcode_state: "IDLE" }),
				running(bothMapped),
			).pipe(Stream.concat(Stream.fail(new PrinterConnectionLost({ reason: "gone" }))))

			// The listener waits a second before it reconnects, so it is checked before then.
			yield* followPrinter.pipe(Effect.provide(makeTestLive(store, dropped)), Effect.forkScoped)
			// The reports pass between fibers, so the clock moves in two steps to let each one run.
			yield* TestClock.adjust("250 millis")
			yield* TestClock.adjust("250 millis")

			expect(store.readings.map((reading) => reading.state)).toEqual([
				"offline",
				"idle",
				"printing",
				"offline",
			])
			expect(store.readings.at(-1)).toMatchObject({
				connected: false,
				plate: Option.none(),
				updatedAt: Option.some(new Date(0)),
			})
		}),
	)

	it.effect("moves one queue entry to printing when its plate starts, and done when it ends", () =>
		Effect.gen(function* () {
			const store = makeStore()
			const low = queueEntry("0", 0)
			const high = queueEntry("1", 5)
			store.plates.push(clipsPlate)
			store.queue.push(low, high)
			const reached = yield* Deferred.make<void>()
			const end = yield* Deferred.make<void>()
			const feed = replay([
				...printStart(bothMapped),
				// A restarted connection sees the same run again.
				later("1 minute", PrinterEvent.Connected()),
				later("1 second", running(bothMapped)),
			]).pipe(
				Stream.concat(
					Stream.fromEffectDrain(
						Deferred.succeed(reached, undefined).pipe(Effect.andThen(Deferred.await(end))),
					),
				),
				Stream.concat(replay([later("1 hour", finished)])),
			)

			yield* Effect.gen(function* () {
				const listener = yield* Effect.forkChild(followPrinter)
				yield* Deferred.await(reached)
				// The queue is moved by the fiber that records prints, which gets its turn here.
				yield* TestClock.adjust(0)
				yield* runDueActions

				const status = yield* getPrinterStatus()

				expect(status.queueEntryId).toEqual(Option.some(high.id))
				expect(store.queue.map((entry) => entry.status)).toEqual(["queued", "printing"])

				yield* Deferred.succeed(end, undefined)
				yield* Fiber.join(listener)
			}).pipe(Effect.provide(makeTestLive(store, feed)))

			expect(store.queue.map((entry) => entry.status)).toEqual(["queued", "done"])
		}),
	)

	it.effect("records a print with the purpose of the queue entry it completes", () =>
		Effect.gen(function* () {
			const store = makeStore()
			store.plates.push(clipsPlate)
			store.queue.push(queueEntry("0", 0), queueEntry("1", 5, { purpose: "personal" }))

			yield* follow([...printStart(bothMapped), later("1 hour", finished)], store)

			expect(store.jobs[0]?.purpose).toBe("personal")
			expect(store.queue.map((entry) => entry.status)).toEqual(["queued", "done"])
		}),
	)

	// A personal entry that would print next must not lend its purpose to the run already on the printer.
	it.effect("takes the purpose from the printing entry when another is queued ahead of it", () =>
		Effect.gen(function* () {
			const store = makeStore()
			store.plates.push(clipsPlate)
			store.queue.push(
				queueEntry("0", 0, { purpose: "gift", status: "printing" }),
				queueEntry("1", 5, { purpose: "personal" }),
			)

			yield* follow([...printStart(bothMapped), later("1 hour", finished)], store)

			expect(store.jobs[0]?.purpose).toBe("gift")
			expect(store.queue.map((entry) => entry.status)).toEqual(["done", "queued"])
		}),
	)

	it.effect("keeps the entry's purpose on a print that fails, and queues the entry again", () =>
		Effect.gen(function* () {
			const store = makeStore()
			store.plates.push(clipsPlate)
			store.queue.push(queueEntry("0", 0, { purpose: "personal" }))

			yield* follow(
				[...printStart(bothMapped), later("1 hour", delta({ gcode_state: "FAILED" }))],
				store,
			)

			expect(store.jobs[0]?.purpose).toBe("personal")
			expect(store.queue.map((entry) => entry.status)).toEqual(["queued"])
		}),
	)

	// The earlier success made one clip for 100 yen, and the lost run uses 50 g at 2.4 yen a gram.
	it.effect.each([
		{
			run: "a printing personal entry that fails",
			entries: [queueEntry("0", 0, { purpose: "personal", status: "printing" })],
			outcome: "failed" as const,
			purpose: "personal",
			statuses: ["queued"],
			unitCostYen: 100,
		},
		{
			run: "a queued personal entry that is cancelled",
			entries: [queueEntry("0", 0, { purpose: "personal" })],
			outcome: "cancelled" as const,
			purpose: "personal",
			statuses: ["queued"],
			unitCostYen: 100,
		},
		{
			run: "a stock entry that fails",
			entries: [queueEntry("0", 0, { status: "printing" })],
			outcome: "failed" as const,
			purpose: "stock",
			statuses: ["queued"],
			unitCostYen: 220,
		},
		{
			run: "no entry that fails",
			entries: [],
			outcome: "failed" as const,
			purpose: "stock",
			statuses: [],
			unitCostYen: 220,
		},
	])("takes the purpose of a lost run from $run", (lost) =>
		Effect.gen(function* () {
			const store = makeStore()
			store.plates.push(clipsPlate)
			store.queue.push(...lost.entries)

			yield* recordReportedPrint({
				startedAt: new Date(0),
				finishedAt: Option.none(),
				minutes: Option.none(),
				plate: Option.some(clipsPlate.name),
				designSlug: Option.none(),
				outcome: lost.outcome,
				failureReason: Option.none(),
				notes: Option.none(),
				source: Option.some("printer"),
				printerJobId: Option.none(),
				needsReview: Option.none(),
				reviewNote: Option.none(),
				gramsEstimate: Option.none(),
				queueEntryId: Option.none(),
				plateId: Option.none(),
				slicedFileId: Option.none(),
				versionId: Option.none(),
				startedOutside: false,
				filaments: [{ spoolId: whiteId, grams: PositiveGrams.make(50) }],
				outputs: Option.none(),
				advancesQueue: true,
				setup: unknownSetup,
			}).pipe(Effect.provide(makeTestLive(store, Stream.empty)))

			const cost = productCost({
				product: { id: clipId, designId: clipsPlate.designId },
				designProductIds: new Set([clipId]),
				jobs: [earlierSuccess, ...store.jobs],
				settings: defaultSettings,
			})

			expect(store.jobs[0]?.purpose).toBe(lost.purpose)
			expect(store.queue.map((entry) => entry.status)).toEqual(lost.statuses)
			expect(cost.unitCostYen).toEqual(Option.some(lost.unitCostYen))
		}),
	)
})

const hookGrams = 53.22

const hookPlate = (changes: Partial<PlateRecord> = {}) =>
	new PlateRecord({
		...clipsPlate,
		filaments: [
			{
				filamentKey: whiteKey,
				grams: PositiveGrams.make(hookGrams),
				temperatures: Option.none(),
				position: Option.none(),
			},
		],
		slice: Option.some({ current: true, changed: [], checkedAt: new Date(0) }),
		...changes,
	})

const noFile = "the printer did not name a file that can be read over FTP"

const unreadableStore = (plates: ReadonlyArray<PlateRecord>) => {
	const store = makeStore(Option.some(noFile))
	store.plates.push(...plates)

	return store
}

// Only the first slicer filament is used, and it comes from the white spool in ams1-3.
const oneColour = [2]

const whiteFilament = (updatedAt: Date) =>
	new Filament({
		id: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12"),
		studioId: StudioFilamentId.make("P0000000"),
		key: whiteKey,
		productLine: ProductLine.make(whiteKey),
		name: Name.make("Rapid PETG white"),
		brand: Name.make("ELEGOO"),
		material: Material.make("PETG"),
		colourHex: Option.none(),
		diameterMm: 1.75,
		speckleColourHex: Option.none(),
		notes: Option.none(),
		nozzleSettings: [],
		bedSettings: [],
		limits: Option.none(),
		tests: [],
		createdAt: new Date(0),
		updatedAt,
	})

// A sliced file that holds one plate, under the given plate number.
const archiveOfPlate = (index: number) =>
	zipSync({
		"Metadata/slice_info.config": strToU8(
			`<config><plate><metadata key="index" value="${index}"/><filament id="1" type="PETG" color="#FFFFFF" used_g="12.5"/></plate></config>`,
		),
	})

const noteOf = (job: PrintJobRecord | undefined) =>
	Option.getOrElse(job?.reviewNote ?? Option.none(), () => "")

describe("printer listener, a file that cannot be read", () => {
	// The same plate sliced again at a moment of the test clock, which starts at zero.
	const slicedAgain = (at: Date) =>
		hookPlate({
			filaments: [
				{
					filamentKey: whiteKey,
					grams: PositiveGrams.make(27.84),
					temperatures: Option.none(),
					position: Option.none(),
				},
			],
			updatedAt: at,
		})

	const meanwhile = (change: () => void) => Stream.fromEffectDrain(Effect.sync(change))

	const followFeed = (
		feed: Stream.Stream<PrinterEvent, PrinterConnectionLost>,
		store: ReturnType<typeof makeStore>,
	) => followPrinter.pipe(Effect.provide(makeTestLive(store, feed)), Effect.as(store))

	const expectNothingCharged = (store: ReturnType<typeof makeStore>, why: string) => {
		const [job] = store.jobs

		expect(store.jobs).toHaveLength(1)
		expect(job).toMatchObject({ needsReview: true, gramsEstimate: Option.none() })
		expect(gramsBySpool(job)).toEqual({})
		expect(store.spools.get(whiteId)?.remainingGrams).toBe(1000)
		expect(noteOf(job)).toContain(`No grams were recorded: ${noFile}.`)
		expect(noteOf(job)).toContain(why)
	}

	it.effect("charges the plate's grams to the spool in the reported slot, as an estimate", () =>
		Effect.gen(function* () {
			const store = yield* follow(
				[...printStart(oneColour), later("1 hour", finished)],
				unreadableStore([hookPlate()]),
			)
			const [job] = store.jobs

			expect(gramsBySpool(job)).toEqual({ [whiteId]: 53.22 })
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(946.78)
			expect(store.spools.get(supportId)?.remainingGrams).toBe(1000)
			expect(job).toMatchObject({ needsReview: false, gramsEstimate: Option.some("plate") })
			expect(noteOf(job)).toBe(
				`The grams are an estimate from the plate "cable-clips" as it was when the print started, because the sliced file was not read: ${noFile}. The filament flushed as the print starts is not counted, so the true use is a little higher. If this was an older slice, the grams may differ.`,
			)
		}),
	)

	it.effect("charges a stopped print the share of its progress", () =>
		Effect.gen(function* () {
			const store = yield* follow(
				[
					...printStart(oneColour),
					later("20 minutes", delta({ mc_percent: 40, layer_num: 99 })),
					later("1 minute", delta({ gcode_state: "FAILED" })),
				],
				unreadableStore([hookPlate()]),
			)
			const [job] = store.jobs

			expect(gramsBySpool(job)).toEqual({ [whiteId]: 21.25 })
			expect(job?.gramsEstimate).toEqual(Option.some("plate"))
			expect(noteOf(job)).toContain("share of layers printed")
		}),
	)

	it.effect("keeps the grams of the start when the plate is sliced again during the print", () =>
		Effect.gen(function* () {
			const store = unreadableStore([hookPlate()])

			yield* followFeed(
				replay(printStart(oneColour)).pipe(
					Stream.concat(meanwhile(() => store.plates.splice(0, 1, slicedAgain(new Date(400_000))))),
					Stream.concat(replay([later("1 hour", finished)])),
				),
				store,
			)

			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 53.22 })
		}),
	)

	it.effect("takes the grams of a readable file over the plate's", () =>
		Effect.gen(function* () {
			const store = makeStore()
			store.plates.push(hookPlate())

			yield* follow([...printStart(oneColour), later("1 hour", finished)], store)

			// The fixture's file holds two filaments, and this print maps only the first to a tray.
			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 37.28 })
			expect(store.jobs[0]?.gramsEstimate).toEqual(Option.none())
		}),
	)

	it.effect.each([
		{ plate: "no plate", plates: [], why: 'no plate is recorded under the name "cable-clips"' },
		{
			plate: "an old slice",
			plates: [
				hookPlate({
					slice: Option.some({ current: false, changed: ["hook.step"], checkedAt: new Date(0) }),
				}),
			],
			why: "was not current when the print started",
		},
		{
			plate: "a plate listing another filament than the slot holds",
			plates: [
				hookPlate({
					filaments: [
						{
							filamentKey: supportKey,
							grams: PositiveGrams.make(5),
							temperatures: Option.none(),
							position: Option.none(),
						},
					],
				}),
			],
			why: "The slot ams1-3 holds elegoo-rapid-petg-white, which the plate does not list.",
		},
		{
			plate: "a plate changed after the print started",
			plates: [slicedAgain(new Date(90_000))],
			why: 'the plate "cable-clips" was changed after this print started',
		},
	])("charges nothing and asks for review with $plate", ({ plates, why }) =>
		Effect.gen(function* () {
			const store = yield* follow(
				[...printStart(oneColour), later("1 hour", finished)],
				unreadableStore(plates),
			)

			expectNothingCharged(store, why)
		}),
	)

	it.effect("records the print without grams when the plate cannot be read at the start", () =>
		Effect.gen(function* () {
			const store = unreadableStore([hookPlate()])
			store.platesUnreadable = true

			yield* followFeed(
				replay(printStart(oneColour)).pipe(
					Stream.concat(
						meanwhile(() => {
							store.platesUnreadable = false
						}),
					),
					Stream.concat(replay([later("1 hour", finished)])),
				),
				store,
			)

			expectNothingCharged(store, "spooled could not read the plate when the print started")
		}),
	)

	// A restarted spooled joins the print twenty minutes in. The printer says it started at ten.
	const joinedPartway = (startTime: Record<string, unknown>) => [
		later("20 minutes", PrinterEvent.Connected()),
		later(0, message({ ...recorded.print, mapping: oneColour, ...startTime })),
		later("1 hour", finished),
	]
	const startedAtTen = { gcode_start_time: "600" }

	it.effect("charges a print it joined partway when the plate is older than its start", () =>
		Effect.gen(function* () {
			const store = yield* follow(joinedPartway(startedAtTen), unreadableStore([hookPlate()]))

			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 53.22 })
			expect(store.jobs[0]).toMatchObject({
				needsReview: false,
				gramsEstimate: Option.some("plate"),
			})
		}),
	)

	it.effect.each([
		{
			case: "the plate changed since the printer's start",
			plate: slicedAgain(new Date(900_000)),
			startTime: startedAtTen,
			why: "was not last changed clearly before the start the printer gave",
		},
		{
			case: "the printer gives no start time",
			plate: hookPlate(),
			startTime: {},
			why: "the printer gave no start time",
		},
	])("charges nothing for a print it joined partway when $case", ({ plate, startTime, why }) =>
		Effect.gen(function* () {
			const store = yield* follow(joinedPartway(startTime), unreadableStore([plate]))

			expectNothingCharged(store, why)
		}),
	)

	const expectWithheld = (store: ReturnType<typeof makeStore>, why: string) => {
		const [job] = store.jobs

		expect(store.jobs).toHaveLength(1)
		expect(job).toMatchObject({ needsReview: true, gramsEstimate: Option.none() })
		expect(gramsBySpool(job)).toEqual({})
		expect(store.spools.get(whiteId)?.remainingGrams).toBe(1000)
		expect(noteOf(job)).toContain(why)
	}

	it.effect.each([
		{
			evidence: "the plate number is above one, in a file that holds plate one",
			plateNumber: 2,
			holds: 1,
		},
		{ evidence: "the file holds another plate than the one printed", plateNumber: 1, holds: 3 },
	])("charges nothing from the plate when $evidence", ({ plateNumber, holds }) =>
		Effect.gen(function* () {
			const store = makeStore()
			store.archive = archiveOfPlate(holds)
			store.plates.push(hookPlate())

			yield* follow(
				[
					...printStart(oneColour),
					later(
						"1 hour",
						delta({
							gcode_state: "FINISH",
							plate_idx: plateNumber,
							gcode_file: `/data/Metadata/plate_${plateNumber}.gcode`,
						}),
					),
				],
				store,
			)

			expectWithheld(store, "does not hold the plate that was printed")
		}),
	)

	it.effect("charges nothing for a plate number above one when no file can be read", () =>
		Effect.gen(function* () {
			const store = yield* follow(
				[...printStart(oneColour), later("1 hour", delta({ gcode_state: "FINISH", plate_idx: 2 }))],
				unreadableStore([hookPlate()]),
			)

			expectNothingCharged(store, "the printer reported plate 2")
		}),
	)

	it.effect("charges nothing when a filament changed after the slice was checked", () =>
		Effect.gen(function* () {
			const store = unreadableStore([hookPlate()])
			store.filaments.push(whiteFilament(new Date(1_000)))

			yield* follow([...printStart(oneColour), later("1 hour", finished)], store)

			expectNothingCharged(store, "Rapid PETG white changed in spooled after the slice")
		}),
	)

	// A report with every field, as the printer answers a request for one. The print started at minute one.
	const full = (fields: Record<string, unknown> = {}) =>
		message({ ...recorded.print, mapping: oneColour, gcode_start_time: "60", ...fields })

	// The print is running at 30 percent when the connection drops, and the plate is sliced again before it returns.
	const followAcrossReconnect = (
		after: ReadonlyArray<PrinterEvent>,
		before: Record<string, unknown> = {},
	) => {
		const store = unreadableStore([hookPlate()])

		return followFeed(
			replay([
				...printStart(oneColour).slice(0, 3),
				later("2 minutes", full(before)),
				later("20 minutes", delta({ mc_percent: 30 })),
			]).pipe(
				Stream.concat(meanwhile(() => store.plates.splice(0, 1, slicedAgain(new Date(1_400_000))))),
				Stream.concat(
					replay([
						later("10 minutes", PrinterEvent.Connected()),
						...after.map((event) => later("1 second", event)),
					]),
				),
			),
			store,
		)
	}

	const stillGoing = delta({ gcode_state: "RUNNING" })
	const anotherStart = { gcode_start_time: "1800" }

	it.effect.each([
		{
			reports: "a full report of the same run",
			after: [full({ mc_percent: 35 }), finished],
		},
		{
			reports: "partial reports and then a full report of the same run",
			after: [delta({ mc_percent: 31 }), stillGoing, full({ mc_percent: 31 }), finished],
		},
		{
			reports: "a full report that shows the print ended under its confirmed task id",
			after: [full({ gcode_state: "FINISH", mc_percent: 100 })],
		},
	])("keeps the grams of the start after $reports", ({ after }) =>
		Effect.gen(function* () {
			const store = yield* followAcrossReconnect(after)

			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 53.22 })
		}),
	)

	const lostNote = "spooled did not see this print end"

	const expectLost = (job: PrintJobRecord | undefined) => {
		expect(job).toMatchObject({
			outcome: "failed",
			needsReview: true,
			minutes: Option.none(),
			finishedAt: Option.none(),
		})
		expect(gramsBySpool(job)).toEqual({})
		expect(noteOf(job)).toContain(lostNote)
	}

	it.effect.each([
		{
			reports: "a full report without a start time",
			after: [full({ gcode_start_time: undefined, mc_percent: 35 }), finished],
		},
		{
			reports: "a full report of the same job with less progress",
			after: [full({ mc_percent: 29 }), finished],
		},
	])("charges nothing after $reports", ({ after }) =>
		Effect.gen(function* () {
			const store = yield* followAcrossReconnect(after)

			expectWithheld(store, "do not prove that this is the same print")
		}),
	)

	it.effect.each([
		{
			reports: "a stateless report with another start time, then that print running",
			after: [
				delta({ ...anotherStart, mc_percent: 5 }),
				delta({
					...anotherStart,
					gcode_state: "RUNNING",
					subtask_name: recorded.print.subtask_name,
					mc_percent: 31,
				}),
				finished,
			],
		},
		{
			reports: "a state alone, then a full report with another start time",
			after: [stillGoing, full({ ...anotherStart, mc_percent: 5 }), finished],
		},
		{
			reports: "a second drop after a partial report that disagreed",
			after: [
				delta(anotherStart),
				PrinterEvent.Connected(),
				full({ ...anotherStart, mc_percent: 35 }),
				finished,
			],
		},
	])("records two prints after $reports", ({ after }) =>
		Effect.gen(function* () {
			const store = yield* followAcrossReconnect(after)
			const [lost, next] = store.jobs

			expect(store.jobs).toHaveLength(2)
			expectLost(lost)
			expect(gramsBySpool(next)).toEqual({ [whiteId]: 27.84 })
		}),
	)

	// The second print gives no start after the plate was sliced again.
	it.effect.each([
		{
			reports: "a state alone, then a full report with another task id",
			after: [stillGoing, full({ task_id: "2907", mc_percent: 35 }), finished],
		},
		{
			reports: "a full report with less progress and no start time",
			after: [full({ gcode_start_time: undefined, mc_percent: 29 }), finished],
			before: { gcode_start_time: undefined },
		},
	])("charges neither of two prints after $reports", ({ after, before }) =>
		Effect.gen(function* () {
			const store = yield* followAcrossReconnect(after, before)
			const [lost, next] = store.jobs

			expect(store.jobs).toHaveLength(2)
			expectLost(lost)
			expect(next).toMatchObject({ outcome: "success", needsReview: true })
			expect(gramsBySpool(next)).toEqual({})
		}),
	)

	it.effect.each([
		{
			reports: "an end with another start time",
			after: [delta({ ...anotherStart, gcode_state: "FINISH" })],
		},
		{
			reports: "a failure with another start time",
			after: [delta({ ...anotherStart, gcode_state: "FAILED", mc_percent: 10 })],
		},
	])("records only the lost print after $reports", ({ after }) =>
		Effect.gen(function* () {
			const store = yield* followAcrossReconnect(after)

			expect(store.jobs).toHaveLength(1)
			expectLost(store.jobs[0])
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(1000)
		}),
	)

	it.effect.each([
		{ reports: "an end without a full report", after: [finished] },
		{ reports: "partial reports alone", after: [stillGoing, finished] },
	])("keeps the print open after $reports", ({ after }) =>
		Effect.gen(function* () {
			const store = yield* followAcrossReconnect(after)

			expect(store.jobs).toEqual([])
			expect(store.runningPrints.size).toBe(1)
		}),
	)

	it.effect("charges nothing after a reconnection when the run had no task id", () =>
		Effect.gen(function* () {
			const before = { task_id: "0" }
			const store = yield* followAcrossReconnect(
				[full({ ...before, mc_percent: 35 }), finished],
				before,
			)

			expectWithheld(store, "do not prove that this is the same print")
		}),
	)

	// The X2D gives no start time, and its job id stays the same for the whole print.
	it.effect("keeps the grams after a reconnection when the job id alone names the print", () =>
		Effect.gen(function* () {
			const before = { gcode_start_time: undefined }
			const store = yield* followAcrossReconnect(
				[full({ ...before, mc_percent: 35 }), finished],
				before,
			)

			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 53.22 })
		}),
	)

	// A value learned after the drop may belong to a later print, so it proves nothing at the next one.
	it.effect("takes no proof from a start time first heard after the drop", () =>
		Effect.gen(function* () {
			const store = yield* followAcrossReconnect(
				[
					delta(anotherStart),
					PrinterEvent.Connected(),
					full({ ...anotherStart, mc_percent: 35 }),
					finished,
				],
				{ gcode_start_time: undefined },
			)

			expectWithheld(store, "do not prove that this is the same print")
		}),
	)
})

// Both nozzles of the recorded report are HS01 at 0.4 mm with a blank serial, and the build plate is P0101.
describe("printer listener, nozzles and build plate", () => {
	const left = nozzle(801, "left-04", { fits: "left" })
	const right = nozzle(802, "right-04", { fits: "right" })
	const spare = nozzle(803, "spare-04", { fits: "left" })
	const left06 = nozzle(804, "left-06", { fits: "left", diameterMm: 0.6 })
	const textured = bed(811, "textured", { reportedId: Option.some("P0101") })
	const secondTextured = bed(812, "textured-2", { reportedId: Option.some("P0101") })
	const smooth = bed(813, "smooth", { bedType: "High Temp Plate" })

	type FittedStore = ReturnType<typeof makeFittedStore>

	const manualLeft = (nozzleId: NozzleId) =>
		new StoredNozzlePosition({
			position: "left-nozzle",
			nozzleId: Option.some(nozzleId),
			reportedDiameterMm: Option.none(),
			reportedType: Option.none(),
			reportedSerial: Option.none(),
			reportedWear: Option.none(),
			reportedAt: Option.none(),
			assignment: "manual",
			candidateNozzleIds: [],
		})

	const manualBed = (bedId: BedId) =>
		new StoredBedPosition({
			position: "bed",
			bedId: Option.some(bedId),
			reportedId: Option.none(),
			reportedAt: Option.none(),
			assignment: "manual",
			candidateBedIds: [],
		})

	const report = message(recordedFitted.print)
	const deviceReport = (device: Record<string, unknown>) => delta({ device })
	const nozzleReport = (fields: Record<string, unknown>) =>
		deviceReport({ nozzle: { info: [fields] } })

	const fittedAfter = (fitted: FittedStore, events: ReadonlyArray<PrinterEvent>) =>
		follow(
			[later(0, PrinterEvent.Connected()), ...events.map((event) => later("1 minute", event))],
			{ ...makeStore(), fitted },
		).pipe(
			Effect.map(() => {
				const bedStored = fitted.bedPositions[0]

				// biome-ignore lint/plugin: a thrown error is how a test helper fails the test.
				if (bedStored === undefined) throw new Error("the bed position was not stored")

				return describeFitted(
					{ nozzles: fitted.nozzlePositions, bed: bedStored },
					fitted.nozzles,
					fitted.beds,
				)
			}),
		)

	const keyOf = (position: FittedNozzle | FittedBed): Option.Option<string> =>
		"bed" in position
			? Option.map(position.bed, ({ key }) => key)
			: Option.map(position.nozzle, ({ key }) => key)

	const brief = (position: FittedNozzle | FittedBed) => ({
		fitted: Option.getOrNull(keyOf(position)),
		assignment: position.assignment,
		candidates: [...position.candidateKeys],
		contradicted: position.contradicted,
	})

	const nothing = { fitted: null, assignment: "auto", candidates: [], contradicted: false }

	it.effect("stores the report beside each position when nothing is recorded", () =>
		Effect.gen(function* () {
			const fitted = yield* fittedAfter(makeFittedStore(), [report])

			expect([fitted.leftNozzle, fitted.rightNozzle, fitted.bed].map(brief)).toEqual([
				nothing,
				nothing,
				nothing,
			])
			expect(fitted.leftNozzle.reported).toEqual(
				Option.some({
					diameterMm: Option.some(0.4),
					type: Option.some("HS01"),
					flow: Option.some("standard"),
					material: Option.some("Hardened steel"),
					serial: Option.none(),
					wear: Option.some(0),
				}),
			)
			expect(fitted.bed.reportedId).toEqual(Option.some("P0101"))
		}),
	)

	it.effect("fits the only item that agrees", () =>
		Effect.gen(function* () {
			const fitted = yield* fittedAfter(
				makeFittedStore([left, right, left06], [textured, smooth]),
				[report],
			)

			expect([fitted.leftNozzle, fitted.rightNozzle, fitted.bed].map(brief)).toEqual([
				{ ...nothing, fitted: "left-04" },
				{ ...nothing, fitted: "right-04" },
				{ ...nothing, fitted: "textured" },
			])
		}),
	)

	it.effect("asks when two items agree", () =>
		Effect.gen(function* () {
			const fitted = yield* fittedAfter(
				makeFittedStore([left, spare, right], [textured, secondTextured]),
				[report],
			)

			expect([fitted.leftNozzle, fitted.rightNozzle, fitted.bed].map(brief)).toEqual([
				{ ...nothing, assignment: "asked", candidates: ["left-04", "spare-04"] },
				{ ...nothing, fitted: "right-04" },
				{ ...nothing, assignment: "asked", candidates: ["textured", "textured-2"] },
			])
		}),
	)

	it.effect("asks on both sides about one nozzle that could be on either", () =>
		Effect.gen(function* () {
			const fitted = yield* fittedAfter(makeFittedStore([nozzle(805, "either-04")]), [report])

			expect([fitted.leftNozzle, fitted.rightNozzle].map(brief)).toEqual([
				{ ...nothing, assignment: "asked", candidates: ["either-04"] },
				{ ...nothing, assignment: "asked", candidates: ["either-04"] },
			])
		}),
	)

	it.effect("shows a manual choice the report contradicts when nothing else can be it", () =>
		Effect.gen(function* () {
			const store = makeFittedStore(
				[left06],
				[bed(814, "other", { reportedId: Option.some("P9") })],
			)
			store.nozzlePositions.push(manualLeft(left06.id))
			store.bedPositions.push(manualBed(store.beds[0]?.id ?? textured.id))
			const fitted = yield* fittedAfter(store, [report])

			expect([fitted.leftNozzle, fitted.bed].map(brief)).toEqual([
				{ ...nothing, fitted: "left-06", assignment: "manual", contradicted: true },
				{ ...nothing, fitted: "other", assignment: "manual", contradicted: true },
			])
			expect(fitted.leftNozzle.mismatches).toEqual([
				{ field: "diameterMm", fitted: "0.6", reported: "0.4" },
			])
			expect(fitted.bed.mismatches).toEqual([
				{ field: "reportedId", fitted: "P9", reported: "P0101" },
			])
		}),
	)

	it.effect("replaces a contradicted manual choice with the only item that agrees", () =>
		Effect.gen(function* () {
			const store = makeFittedStore([left, left06], [textured, smooth])
			store.nozzlePositions.push(manualLeft(left06.id))
			store.bedPositions.push(manualBed(smooth.id))
			const fitted = yield* fittedAfter(store, [report])

			expect([fitted.leftNozzle, fitted.bed].map(brief)).toEqual([
				{ ...nothing, fitted: "left-04" },
				{ ...nothing, fitted: "textured" },
			])
		}),
	)

	it.effect("keeps a manual choice the report agrees with over a second candidate", () =>
		Effect.gen(function* () {
			const store = makeFittedStore([left, spare], [textured, secondTextured])
			store.nozzlePositions.push(manualLeft(spare.id))
			store.bedPositions.push(manualBed(secondTextured.id))
			const fitted = yield* fittedAfter(store, [report, report])

			expect([fitted.leftNozzle, fitted.bed].map(brief)).toEqual([
				{ ...nothing, fitted: "spare-04", assignment: "manual" },
				{ ...nothing, fitted: "textured-2", assignment: "manual" },
			])
		}),
	)

	it.effect("fits the nozzle whose serial the printer reports before any other", () =>
		Effect.gen(function* () {
			const known = nozzle(806, "known", {
				fits: "left",
				diameterMm: 0.6,
				serial: Option.some("N-1"),
			})
			const fitted = yield* fittedAfter(makeFittedStore([left, known]), [
				report,
				nozzleReport({ id: 1, diameter: 0.4, type: "HS01", sn: "N-1" }),
			])

			expect(brief(fitted.leftNozzle)).toEqual({ ...nothing, fitted: "known" })
			expect(fitted.leftNozzle.mismatches).toEqual([
				{ field: "diameterMm", fitted: "0.6", reported: "0.4" },
			])
		}),
	)

	it.effect("shows a type code it cannot place as reported, and fits nothing", () =>
		Effect.gen(function* () {
			const fitted = yield* fittedAfter(makeFittedStore([left]), [
				report,
				nozzleReport({ id: 1, diameter: 0.4, type: "ZZ99", sn: "" }),
			])

			expect(brief(fitted.leftNozzle)).toEqual(nothing)
			expect(Option.getOrThrow(fitted.leftNozzle.reported)).toMatchObject({
				type: Option.some("ZZ99"),
				flow: Option.none(),
				material: Option.none(),
			})
		}),
	)

	it.effect("ignores a nozzle in a rack and matches no build plate to a blank id", () =>
		Effect.gen(function* () {
			const store = makeFittedStore([left], [smooth])
			const fitted = yield* fittedAfter(store, [
				report,
				deviceReport({
					nozzle: { info: [{ id: 16, diameter: 0.8, type: "HH01", sn: "" }] },
					plate: { cur_id: "" },
				}),
			])

			expect(brief(fitted.leftNozzle)).toEqual({ ...nothing, fitted: "left-04" })
			expect(brief(fitted.bed)).toEqual(nothing)
			expect(fitted.bed.reportedId).toEqual(Option.none())
		}),
	)

	it.effect("records the setup a print started with, not the one it ended with", () =>
		Effect.gen(function* () {
			const store = { ...makeStore(), fitted: makeFittedStore([left, right, left06], [textured]) }

			yield* follow(
				[
					later(0, PrinterEvent.Connected()),
					later(0, report),
					...printStart(bothMapped).slice(1),
					later("1 hour", nozzleReport({ id: 1, diameter: 0.6, type: "HS01", sn: "" })),
					later("1 minute", finished),
				],
				store,
			)

			expect(store.fitted.nozzlePositions.map((position) => position.nozzleId)).toEqual([
				Option.some(left06.id),
				Option.some(right.id),
			])
			expect(store.jobs[0]).toMatchObject({
				leftNozzleId: Option.some(left.id),
				rightNozzleId: Option.some(right.id),
				bedId: Option.some(textured.id),
			})
		}),
	)

	it.effect("saves the plate id at the first layer and records the print on that plate", () =>
		Effect.gen(function* () {
			// Another build plate has the reported id, so the choice reads as contradicted until the id is saved.
			const second = bed(815, "second")
			const store = { ...makeStore(), fitted: makeFittedStore([], [textured, second]) }
			store.fitted.bedPositions.push(
				new StoredBedPosition({
					...manualBed(second.id),
					reportedId: Option.some("P0101"),
					reportedAt: Option.some(new Date(0)),
				}),
			)

			yield* follow(
				[
					later(0, PrinterEvent.Connected()),
					...printStart(bothMapped).slice(1),
					later("1 hour", finished),
				],
				store,
			)

			expect(store.fitted.beds.map(({ reportedId }) => reportedId)).toEqual([
				Option.some("P0101"),
				Option.some("P0101"),
			])
			expect(store.jobs[0]).toMatchObject({ bedId: Option.some(second.id) })
		}),
	)

	it.effect.each([
		{ when: "in the report that starts the run", startLayer: 1 },
		{ when: "in a later report", startLayer: 0 },
	])("links the plate id $when, and still charges the plate read at the start", ({ startLayer }) =>
		Effect.gen(function* () {
			const chosen = bed(815, "chosen")
			const store = { ...unreadableStore([hookPlate()]), fitted: makeFittedStore([], [chosen]) }
			store.fitted.bedPositions.push(
				new StoredBedPosition({
					...manualBed(chosen.id),
					reportedId: Option.some("P0101"),
					reportedAt: Option.some(new Date(0)),
				}),
			)
			const slicedAgain = hookPlate({
				filaments: [
					{
						filamentKey: whiteKey,
						grams: PositiveGrams.make(27.84),
						temperatures: Option.none(),
						position: Option.none(),
					},
				],
				updatedAt: new Date(400_000),
			})
			const feed = replay([
				...printStart(oneColour).slice(0, -1),
				later(
					"2 minutes",
					message({ ...recorded.print, mapping: oneColour, layer_num: startLayer }),
				),
			]).pipe(
				Stream.concat(
					Stream.fromEffectDrain(Effect.sync(() => store.plates.splice(0, 1, slicedAgain))),
				),
				Stream.concat(
					replay([later("5 minutes", delta({ layer_num: 1 })), later("1 hour", finished)]),
				),
			)

			yield* followPrinter.pipe(Effect.provide(makeTestLive(store, feed)))

			expect(store.fitted.beds.map(({ reportedId }) => reportedId)).toEqual([Option.some("P0101")])
			expect(store.jobs).toHaveLength(1)
			expect(store.jobs[0]).toMatchObject({
				bedId: Option.some(chosen.id),
				gramsEstimate: Option.some("plate"),
			})
			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: hookGrams })
		}),
	)

	it.effect("records no nozzle that the report contradicts", () =>
		Effect.gen(function* () {
			const store = { ...makeStore(), fitted: makeFittedStore([left06]) }
			store.fitted.nozzlePositions.push(manualLeft(left06.id))

			yield* follow(
				[
					later(0, PrinterEvent.Connected()),
					later(0, report),
					...printStart(bothMapped).slice(1),
					later("1 hour", finished),
				],
				store,
			)

			expect(store.jobs[0]).toMatchObject({
				leftNozzleId: Option.none(),
				rightNozzleId: Option.none(),
				bedId: Option.none(),
			})
		}),
	)
})

const alertSubjects = (store: ReturnType<typeof makeStore>) =>
	[...store.alerts.alerts.values()].map((alert) => alert.subject)

// The full report a printer sends when the server connects after the print has ended.
const foundFinished = message({
	...recorded.print,
	mapping: bothMapped,
	gcode_state: "FINISH",
	mc_percent: 100,
})

const reconnected = [later(0, PrinterEvent.Connected()), later(0, foundFinished)]

describe("printer listener, alerts", () => {
	it.effect("announces a finished print once, with what its job recorded", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("1 hour", finished),
				later("1 minute", finished),
			])

			expect(alertSubjects(store)).toMatchObject([
				{
					_tag: "PrintEnded",
					outcome: "success",
					reportedLate: false,
					recorded: Option.some({ printJobId: store.jobs[0]?.id, gramsEstimated: false }),
				},
			])
		}),
	)

	it.effect("announces a failed print with the progress it reached", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("20 minutes", delta({ mc_percent: 43 })),
				later("1 second", delta({ gcode_state: "FAILED" })),
			])

			expect(alertSubjects(store)).toMatchObject([
				{ _tag: "PrintEnded", outcome: "failed", progressPercent: Option.some(43) },
			])
		}),
	)

	it.effect("announces an end it finds after a restart, once over further restarts", () =>
		Effect.gen(function* () {
			const store = yield* follow(printStart(bothMapped))

			yield* TestClock.adjust("1 hour")
			yield* follow(reconnected, store)
			yield* follow(reconnected, store)

			expect(alertSubjects(store)).toMatchObject([
				{ _tag: "PrintEnded", outcome: "success", reportedLate: true },
			])
		}),
	)

	it.effect(
		"records an end found after a restart with its time when the task id is confirmed",
		() =>
			Effect.gen(function* () {
				const store = yield* follow(printStart(bothMapped))

				yield* TestClock.adjust("2 minutes")
				yield* follow(reconnected, store)
				yield* follow(reconnected, store)

				const [job] = store.jobs

				expect(store.jobs).toHaveLength(1)
				expect(job).toMatchObject({
					outcome: "success",
					reviewNote: Option.some(OUTSIDE_NOTE),
					finishedAt: Option.some(new Date(5 * 60_000)),
					minutes: Option.some(4),
				})
				expect(Option.getOrElse(job?.notes ?? Option.none(), () => "")).toContain("120 seconds")
			}),
	)

	it.effect("says nothing of an end found long after the print was last heard of", () =>
		Effect.gen(function* () {
			const store = yield* follow(printStart(bothMapped))

			yield* TestClock.adjust("7 hours")
			yield* follow(reconnected, store)

			expect(store.jobs).toHaveLength(1)
			expect(alertSubjects(store)).toEqual([])
		}),
	)

	it.effect("announces an error that pauses the print, once over repeated reports", () =>
		Effect.gen(function* () {
			const paused = delta({ gcode_state: "PAUSE", print_error: 0x03008004 })
			const store = yield* follow([
				...printStart(bothMapped),
				later("1 minute", paused),
				later("1 second", paused),
				later("1 second", PrinterEvent.Connected()),
				later("1 second", paused),
			])

			expect(alertSubjects(store)).toMatchObject([{ _tag: "PrinterProblem", code: 0x03008004 }])
		}),
	)

	it.effect("says nothing of a pause the owner asked for", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("1 minute", delta({ gcode_state: "PAUSE", print_error: 0 })),
			])

			expect(alertSubjects(store)).toEqual([])
		}),
	)
})

// Tray 2 is the slot ams1-3, which the store holds the white spool in. The printer sends the full AMS block about once a second.
const trayTwo = (tray: Record<string, unknown>, present: boolean) =>
	delta({
		ams: {
			ams: [{ id: "0", tray: [{ id: "2", ...tray }] }],
			ams_exist_bits: "1",
			tray_exist_bits: present ? "4" : "0",
			power_on_flag: true,
		},
	})

const whiteTray = trayTwo(
	{ state: 11, tray_type: "PETG", tray_color: "FFFFFFFF", tray_info_idx: "GFG99" },
	true,
)
const blackTray = trayTwo(
	{ state: 11, tray_type: "PETG", tray_color: "000000FF", tray_info_idx: "GFG99" },
	true,
)
const noTray = trayTwo({ state: 10 }, false)

const gapOf = (seconds: number): ReadonlyArray<Moment> =>
	Array.from({ length: seconds }, () => later("1 second", noTray))

describe("printer listener, which spool a print is charged to", () => {
	it.effect("charges a print that starts during a short gap in its slot to the spool there", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				later(0, PrinterEvent.Connected()),
				later(0, whiteTray),
				...gapOf(5),
				later("1 second", delta({ gcode_state: "PREPARE", mc_percent: 0 })),
				later("2 minutes", running(bothMapped)),
				later("1 hour", finished),
			])

			expect(store.jobs).toHaveLength(1)
			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 37.28, [supportId]: 8.39 })
			expect(store.jobs[0]?.reviewNote).toStrictEqual(Option.some(OUTSIDE_NOTE))
		}),
	)

	it.effect("charges the spool once when the slot goes empty and comes back during a print", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later(0, whiteTray),
				later("10 minutes", noTray),
				...gapOf(20),
				later("1 second", whiteTray),
				later("1 hour", finished),
				later("1 second", finished),
			])

			expect(store.jobs).toHaveLength(1)
			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 37.28, [supportId]: 8.39 })
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(962.72)
		}),
	)

	it.effect("keeps the spool of a slot through a restart in the middle of a gap", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later(0, whiteTray),
				later("10 minutes", noTray),
			])

			yield* TestClock.adjust("5 minutes")
			yield* follow(
				[later(0, PrinterEvent.Connected()), later(0, noTray), later("1 hour", foundFinished)],
				store,
			)
			yield* follow(reconnected, store)

			expect(store.jobs).toHaveLength(1)
			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 37.28, [supportId]: 8.39 })
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(962.72)
		}),
	)

	it.effect("charges nothing to a spool taken out for good before the print starts", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				later(0, PrinterEvent.Connected()),
				later(0, whiteTray),
				...gapOf(130),
				later("1 second", delta({ gcode_state: "PREPARE", mc_percent: 0 })),
				later("2 minutes", running(bothMapped)),
				later("1 hour", finished),
			])

			expect(store.jobs).toHaveLength(1)
			expect(gramsBySpool(store.jobs[0])).toEqual({ [supportId]: 8.39 })
			expect(store.jobs[0]?.needsReview).toBe(true)
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(1000)
		}),
	)

	it.effect("does not charge the spool that was swapped out before the print starts", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				later(0, PrinterEvent.Connected()),
				later(0, whiteTray),
				later("1 second", blackTray),
				later("1 second", delta({ gcode_state: "PREPARE", mc_percent: 0 })),
				later("2 minutes", running(bothMapped)),
				later("1 hour", finished),
			])

			expect(gramsBySpool(store.jobs[0])[whiteId]).toBeUndefined()
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(1000)
		}),
	)

	it.effect("flags a print whose tray was swapped for filament nobody matched", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later(0, whiteTray),
				later("10 minutes", blackTray),
				later("1 hour", finished),
			])
			const [job] = store.jobs

			expect(store.jobs).toHaveLength(1)
			expect(job?.needsReview).toBe(true)
			expect(gramsBySpool(job)).toEqual({ [supportId]: 8.39 })
			expect(store.spools.get(whiteId)?.remainingGrams).toBe(1000)
		}),
	)
})

describe("printer listener, a spool that does not match its slot", () => {
	const recordedAsPla = new Filament({
		id: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12"),
		studioId: StudioFilamentId.make("P0000000"),
		key: whiteKey,
		productLine: ProductLine.make(whiteKey),
		name: "PLA white",
		brand: "Elegoo",
		material: Material.make("PLA"),
		colourHex: Option.some("#ffffff"),
		diameterMm: 1.75,
		nozzleSettings: [],
		speckleColourHex: Option.none(),
		notes: Option.none(),
		bedSettings: [],
		limits: Option.none(),
		tests: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

	const storeWith = (slotMismatch: boolean) => {
		const store = makeStore()

		store.filaments.push(recordedAsPla)
		store.alerts.settings = new AlertSettings({ ...defaultAlertSettings, slotMismatch })

		return store
	}

	it.effect("stays quiet while the alert is off", () =>
		Effect.gen(function* () {
			const store = yield* follow(
				[later(0, PrinterEvent.Connected()), later(0, whiteTray)],
				storeWith(false),
			)

			expect(alertSubjects(store)).toEqual([])
		}),
	)

	it.effect("warns once when the printer reports another material than the spool is", () =>
		Effect.gen(function* () {
			const store = yield* follow(
				[
					later(0, PrinterEvent.Connected()),
					later(0, whiteTray),
					later("1 second", whiteTray),
					later("1 second", whiteTray),
				],
				storeWith(true),
			)

			expect(alertSubjects(store)).toMatchObject([{ _tag: "SlotMismatch" }])
		}),
	)
})

// The unit of the white spool, with the humidity percentage and the drying fields the X2D sends.
const unitOne = (unit: Record<string, unknown>) => delta({ ams: { ams: [{ id: "0", ...unit }] } })

// The drying phase is bits 4 to 7 of info.
const resting = (humidity: number) =>
	unitOne({ humidity_raw: String(humidity), info: "11001E03", dry_time: 0 })
const drying = (minutesLeft: number) =>
	unitOne({ humidity_raw: "30", info: "11001E23", dry_time: minutesLeft })
const cooling = unitOne({ humidity_raw: "30", info: "11001E33", dry_time: 0 })

describe("printer listener, drying an AMS", () => {
	it.effect("dates the spools of the unit when a cycle runs to its end", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				later(0, PrinterEvent.Connected()),
				later(0, resting(30)),
				later("1 minute", drying(480)),
				later("479 minutes", drying(1)),
				later("1 minute", cooling),
				later("30 minutes", resting(18)),
			])

			expect(store.spools.get(whiteId)?.lastDriedOn).toEqual(Option.some("1970-01-01"))
			expect(store.spools.get(supportId)?.lastDriedOn).toEqual(Option.none())
		}),
	)

	it.effect("dates nothing when the connection drops through the end of the cycle", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				later(0, PrinterEvent.Connected()),
				later(0, resting(30)),
				later("1 minute", drying(480)),
				later("479 minutes", drying(1)),
				later("1 minute", PrinterEvent.Connected()),
				later("30 minutes", resting(18)),
			])

			expect(store.spools.get(whiteId)?.lastDriedOn).toEqual(Option.none())
		}),
	)
})

describe("printer listener, a damp AMS", () => {
	const storeWith = (amsHumidity: boolean, limit: number) => {
		const store = makeStore()

		store.alerts.settings = new AlertSettings({
			...defaultAlertSettings,
			amsHumidity,
			humidityLimitPercent: Option.some(limit),
		})

		return store
	}

	it.effect("alerts once when the unit stays above the limit for fifteen minutes", () =>
		Effect.gen(function* () {
			const store = yield* follow(
				[
					later(0, PrinterEvent.Connected()),
					later(0, resting(41)),
					later("10 minutes", resting(41)),
					later("5 minutes", resting(41)),
					later("5 minutes", resting(41)),
				],
				storeWith(true, 20),
			)

			expect(alertSubjects(store)).toMatchObject([
				{ _tag: "AmsHumidityHigh", unit: "ams1", percent: 41, limit: 20 },
			])
		}),
	)

	it.effect("stays quiet below the limit or while the alert is off", () =>
		Effect.gen(function* () {
			const events = [
				later(0, PrinterEvent.Connected()),
				later(0, resting(41)),
				later("20 minutes", resting(41)),
			]
			const below = yield* follow(events, storeWith(true, 60))
			const off = yield* follow(events, storeWith(false, 20))

			expect(alertSubjects(below)).toEqual([])
			expect(alertSubjects(off)).toEqual([])
		}),
	)
})

describe("the stored print report", () => {
	it.effect(
		"stores what the printer last said about the print, and clears it once the print finishes",
		() =>
			Effect.gen(function* () {
				const printing = yield* follow([
					...printStart(bothMapped),
					later("1 minute", delta({ mc_remaining_time: 50, mc_percent: 66 })),
				])

				expect(
					Option.map(printing.printReport.current, ({ state, plate, remainingMinutes }) => ({
						state,
						plate,
						remainingMinutes,
					})),
				).toStrictEqual(
					Option.some({
						state: "printing",
						plate: Option.some("cable-clips"),
						remainingMinutes: Option.some(50),
					}),
				)

				const ended = yield* follow([...printStart(bothMapped), later("1 hour", finished)])

				expect(ended.printReport.current).toStrictEqual(Option.none())
			}),
	)

	it.effect("keeps the stored report across a restart until the printer reports again", () =>
		Effect.gen(function* () {
			const store = makeStore()
			const report = new PrintReport({
				state: "printing",
				plate: Option.some("cable-clips"),
				startedAt: Option.some(new Date("2026-12-03T12:32:00Z")),
				remainingMinutes: Option.some(50),
				progressPercent: Option.some(66),
				reportedAt: new Date("2026-12-03T14:30:00Z"),
			})

			store.printReport.current = Option.some(report)

			const restarted = yield* follow([later(0, PrinterEvent.Connected())], store)

			expect(restarted.printReport.current).toStrictEqual(Option.some(report))
		}),
	)
})

describe("printer listener, a print spooled started", () => {
	const hangers = Name.make("hangers")
	const otherPlateId = PlateId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b40")
	const hangersPlate = hookPlate({ name: hangers })
	// A plate of the same name on another design, which name matching cannot tell apart.
	const otherHangers = hookPlate({
		id: otherPlateId,
		designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b41"),
		designSlug: Slug.make("towel-hooks"),
		name: hangers,
	})
	const entry = exampleQueueEntry({
		id: QueueEntryId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b42"),
		plateId: Option.some(clipsPlateId),
		plateName: Option.some(hangers),
		designSlug: Option.some(clipsPlate.designSlug),
		minutes: Option.some(60),
		purpose: "personal",
	})
	const cloudUrl = "https://public-cdn.bblmw.com/upload/print.gcode.3mf"
	// What the X2D reports for a file Studio downloaded from a link without a name.
	const asDownloaded = (mapping: ReadonlyArray<number>) =>
		message({ ...recorded.print, mapping, subtask_name: "print.gcode", url: cloudUrl })

	// Studio pressed Send 50 seconds in, and the printer shows the run at one minute.
	const sentAt = new Date(50_000)
	const startOf = (state: PrintStartState) =>
		new PrintStart({
			id: "start-1",
			queueEntryId: entry.id,
			plateName: hangers,
			state,
			error:
				state === "failed"
					? Option.some(
							notConfirmed("The printer did not start", "never", "Read the printer").failure,
						)
					: Option.none(),
			mismatches: [],
			requestedAt: new Date(10_000),
			settledAt: state === "failed" ? Option.some(new Date(55_000)) : Option.none(),
			sentAt: Option.some(sentAt),
			runFirstSeenAt: Option.none(),
		})

	const sendsAndPrints = [
		later(0, PrinterEvent.Connected()),
		later(0, delta({ gcode_state: "IDLE" })),
		later(
			"1 minute",
			delta({ gcode_state: "PREPARE", mc_percent: 0, subtask_name: "print.gcode" }),
		),
		later("2 minutes", asDownloaded(oneColour)),
	]

	const workshop = () => {
		const store = unreadableStore([hangersPlate, otherHangers])
		store.queue.push(entry)

		return store
	}

	// The start is the latest one before the first report, as when start-print pressed Send.
	const followStarted = (
		moments: ReadonlyArray<Moment>,
		store: ReturnType<typeof makeStore>,
		start: Option.Option<PrintStart>,
	) =>
		Effect.gen(function* () {
			const held: { starts: Option.Option<PrintStarts["Service"]> } = { starts: Option.none() }
			const starts = Layer.effect(
				PrintStarts,
				Effect.gen(function* () {
					const inMemory = yield* PrintStarts

					if (Option.isSome(start)) yield* inMemory.begin(start.value).pipe(Effect.orDie)
					held.starts = Option.some(inMemory)

					return inMemory
				}),
			).pipe(Layer.provide(PrintStartsInMemory))

			yield* followPrinter.pipe(Effect.provide(makeTestLive(store, replay(moments), starts)))

			const latest = yield* Option.match(held.starts, {
				onNone: () => Effect.succeedNone,
				onSome: (service) => service.latest,
			})

			return { store, latest }
		})

	const platesShown = (store: ReturnType<typeof makeStore>) =>
		new Set(store.readings.flatMap((reading) => Option.toArray(reading.plate)))

	it.effect.each(["starting", "failed"] as const)(
		"shows a %s start's run under its plate and keeps the link on the running print",
		(state) =>
			Effect.gen(function* () {
				const { store, latest } = yield* followStarted(
					sendsAndPrints,
					workshop(),
					Option.some(startOf(state)),
				)

				expect(platesShown(store)).toEqual(new Set(["hangers"]))
				expect(
					Option.map(latest, ({ state, error, runFirstSeenAt }) => ({
						state,
						error,
						runFirstSeenAt,
					})),
				).toStrictEqual(
					Option.some({
						state: "started",
						error: Option.none(),
						runFirstSeenAt: Option.some(new Date(60_000)),
					}),
				)

				const [print] = store.runningPrints.values()

				expect(print?.run.plateName).toStrictEqual(Option.some("hangers"))
				expect(print?.run.startLink).toStrictEqual(
					Option.some({
						startId: "start-1",
						queueEntryId: entry.id,
						plateId: Option.some(clipsPlateId),
						plateName: "hangers",
					}),
				)
				expect(store.queue.map(({ status }) => status)).toEqual(["printing"])
				expect(store.waitingActions.map(({ subject }) => subject)).toEqual(["hangers"])
			}),
	)

	it.effect.each(["starting", "failed"] as const)(
		"records a %s start's run on its plate, with the plate's grams, and completes its entry",
		(state) =>
			Effect.gen(function* () {
				const { store } = yield* followStarted(
					[...sendsAndPrints, later("1 hour", finished)],
					workshop(),
					Option.some(startOf(state)),
				)
				const [job] = store.jobs

				expect(store.jobs).toHaveLength(1)
				expect(job).toMatchObject({
					plate: Option.some("hangers"),
					plateId: Option.some(clipsPlateId),
					purpose: "personal",
					needsReview: false,
					gramsEstimate: Option.some("plate"),
				})
				expect(gramsBySpool(job)).toEqual({ [whiteId]: hookGrams })
				expect(store.queue).toMatchObject([
					{ id: entry.id, status: "done", printJobId: Option.some(job?.id) },
				])
			}),
	)

	it.effect(
		"keeps a linked run across a dropped connection, though the printer names another file",
		() =>
			Effect.gen(function* () {
				const { store } = yield* followStarted(
					[
						...sendsAndPrints,
						later("10 minutes", PrinterEvent.Connected()),
						later("1 second", asDownloaded(oneColour)),
						later("1 hour", finished),
					],
					workshop(),
					Option.some(startOf("starting")),
				)

				expect(store.jobs.map(({ plate, plateId }) => ({ plate, plateId }))).toStrictEqual([
					{ plate: Option.some("hangers"), plateId: Option.some(clipsPlateId) },
				])
				expect(store.queue.map(({ status }) => status)).toEqual(["done"])
			}),
	)

	it.effect("matches a print started by hand in Studio by the name the printer gives", () =>
		Effect.gen(function* () {
			const { store } = yield* followStarted(
				[...sendsAndPrints, later("1 hour", finished)],
				workshop(),
				Option.none(),
			)
			const [job] = store.jobs

			expect(platesShown(store)).toEqual(new Set(["print.gcode"]))
			expect(job).toMatchObject({ plate: Option.some("print.gcode"), plateId: Option.none() })
			expect(gramsBySpool(job)).toEqual({})
			expect(store.queue.map(({ status }) => status)).toEqual(["queued"])
		}),
	)

	it.effect.each([
		{ case: "never pressed Send", start: { sentAt: Option.none() } },
		{
			case: "pressed Send more than 5 minutes before the run",
			start: { sentAt: Option.some(new Date(-250_000)) },
		},
		{
			case: "pressed Send more than 15 seconds after the run",
			start: { sentAt: Option.some(new Date(76_000)) },
		},
	])("does not link a run to a start that $case", ({ start }) =>
		Effect.gen(function* () {
			const { store, latest } = yield* followStarted(
				[...sendsAndPrints, later("1 hour", finished)],
				workshop(),
				Option.some(new PrintStart({ ...startOf("failed"), ...start })),
			)

			expect(store.jobs[0]?.plate).toStrictEqual(Option.some("print.gcode"))
			expect(Option.flatMap(latest, ({ runFirstSeenAt }) => runFirstSeenAt)).toStrictEqual(
				Option.none(),
			)
			expect(store.queue.map(({ status }) => status)).toEqual(["queued"])
		}),
	)

	it.effect("does not link a second run to a start that already has its run", () =>
		Effect.gen(function* () {
			const { store } = yield* followStarted(
				[
					...sendsAndPrints,
					later("10 seconds", finished),
					later("10 seconds", delta({ gcode_state: "PREPARE", mc_percent: 0, task_id: "2907" })),
					later(
						"10 seconds",
						message({
							...recorded.print,
							mapping: oneColour,
							subtask_name: "print.gcode",
							url: cloudUrl,
							task_id: "2907",
						}),
					),
					later("10 seconds", finished),
				],
				workshop(),
				Option.some(startOf("starting")),
			)

			expect(store.jobs.map(({ plate }) => plate)).toStrictEqual([
				Option.some("hangers"),
				Option.some("print.gcode"),
			])
		}),
	)
})
