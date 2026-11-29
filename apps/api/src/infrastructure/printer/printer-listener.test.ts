import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { type Duration, Effect, Layer, Option, Result, Stream } from "effect"
import { TestClock } from "effect/testing"
import { strToU8, zipSync } from "fflate"
import { followPrinter } from "../../application/use-case/follow-printer"
import { FilamentId } from "../../domain/models/filament"
import { PrintJobRecord } from "../../domain/models/print-job"
import { PrinterEvent } from "../../domain/models/printer-report"
import { PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { Spool, SpoolId } from "../../domain/models/spool"
import { CalendarDate, FilamentKey, Grams, PositiveGrams, Yen } from "../../domain/models/values"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { TrayProfileRepository } from "../../domain/repositories/tray-profile-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import recorded from "./fixtures/x2d-running.json"
import { decodeReport } from "./report"
import { printedPlate, readSlicedPlates } from "./slice-info"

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

const makeStore = () => {
	const spool = (id: SpoolId) =>
		new Spool({
			id,
			filamentId: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12"),
			shop: "Amazon",
			purchasedOn: CalendarDate.make("2026-11-20"),
			priceYen: Yen.make(2400),
			netGrams: PositiveGrams.make(1000),
			remainingGrams: Grams.make(1000),
			status: "open",
			notes: Option.none(),
			createdAt: new Date(0),
			updatedAt: new Date(0),
		})

	const jobs: Array<PrintJobRecord> = []
	const slots = new Map(
		[slot("ams1-3", whiteId), slot("external", supportId)].map((stored) => [stored.slot, stored]),
	)

	return { spools: new Map([whiteId, supportId].map((id) => [id, spool(id)])), slots, jobs }
}

const slot = (name: string, spoolId: SpoolId) =>
	new PrinterSlot({
		slot: SlotName.make(name),
		spoolId: Option.some(spoolId),
		reportedMaterial: Option.none(),
		reportedColourHex: Option.none(),
		reportedPresetId: Option.none(),
		reportedAt: Option.none(),
		assignment: "manual",
		candidateSpoolIds: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const makeTestLive = (store: ReturnType<typeof makeStore>, moments: ReadonlyArray<Moment>) => {
	let nextId = 0

	return Layer.mergeAll(
		Layer.succeed(PrinterFeed, {
			events: Stream.fromIterable(moments).pipe(
				Stream.rechunk(1),
				Stream.mapEffect((moment) => TestClock.adjust(moment.after).pipe(Effect.as(moment.event))),
			),
		}),
		Layer.succeed(PrinterFiles, {
			slicedFilaments: (file) =>
				readSlicedPlates(sliced).pipe(
					Result.flatMap((plates) =>
						printedPlate(plates, file.plateIndex).pipe(
							Result.fromOption(() => "the plate is not in the file"),
						),
					),
					Result.match({
						onFailure: (reason) => Effect.fail(new SliceUnavailable({ reason })),
						onSuccess: (plate) => Effect.succeed(plate.filaments),
					}),
				),
		}),
		Layer.succeed(PrinterSlotRepository, {
			findAll: () =>
				Effect.sync(() =>
					Array.from(store.slots.values(), (stored) => ({
						...stored,
						filamentKey: Option.none(),
					})),
				),
			unload: unused,
			put: unused,
			save: (state) =>
				Effect.sync(() => {
					store.slots.set(
						state.slot,
						new PrinterSlot({ ...state, createdAt: new Date(0), updatedAt: new Date(0) }),
					)
				}),
		}),
		Layer.succeed(FilamentRepository, {
			findAll: () => Effect.succeed([]),
			findByKey: unused,
			insert: unused,
		}),
		Layer.succeed(TrayProfileRepository, {
			find: () => Effect.succeed(Option.none()),
			save: unused,
		}),
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-00000000000${++nextId}`),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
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
		Layer.succeed(PlateRepository, {
			findAll: () => Effect.succeed([]),
			findById: unused,
			insert: unused,
		}),
		Layer.succeed(QueueRepository, {
			lock: () => Effect.void,
			findActive: unused,
			findById: unused,
			insert: unused,
			update: unused,
		}),
		Layer.succeed(OrderRepository, {
			findAll: unused,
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
		}),
		Layer.succeed(SpoolRepository, {
			findAll: () => Effect.succeed([]),
			insert: unused,
			findForUpdate: (id) => Effect.sync(() => Option.fromNullishOr(store.spools.get(id))),
			update: (id, patch) =>
				Effect.sync(() => {
					const current = store.spools.get(id)

					if (current === undefined) return Option.none()

					const updated = new Spool({
						...current,
						remainingGrams: patch.remainingGrams ?? current.remainingGrams,
					})
					store.spools.set(id, updated)

					return Option.some(updated)
				}),
		}),
		Layer.succeed(PrintJobRepository, {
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
						new PrintJobRecord({
							...job,
							designSlug: Option.none(),
							filaments: filaments.map((filament) => ({
								...filament,
								filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
								spoolPriceYen: Yen.make(2400),
								spoolNetGrams: PositiveGrams.make(1000),
							})),
							outputs: [],
							plateOutputs: [],
							createdAt: new Date(0),
							updatedAt: new Date(0),
						}),
					)

					return true
				}),
		}),
	)
}

const follow = (moments: ReadonlyArray<Moment>) => {
	const store = makeStore()

	return followPrinter.pipe(Effect.provide(makeTestLive(store, moments)), Effect.as(store))
}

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
				needsReview: false,
				reviewNote: Option.none(),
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

	it.effect("estimates the grams of a failed print from its last progress", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("20 minutes", delta({ mc_percent: 40 })),
				later("1 minute", delta({ gcode_state: "FAILED", print_error: 117473283 })),
			])
			const [job] = store.jobs

			expect(job?.outcome).toBe("failed")
			expect(job?.needsReview).toBe(false)
			expect(job?.reviewNote).toEqual(Option.some("Grams are estimated from 40% progress."))
			expect(gramsBySpool(job)).toEqual({ [whiteId]: 14.91, [supportId]: 3.36 })
		}),
	)

	// The cancel code is reported only briefly, and the progress can fall back to zero as the print ends.
	it.effect("records a cancelled print as cancelled, keeping the progress it reached", () =>
		Effect.gen(function* () {
			const store = yield* follow([
				...printStart(bothMapped),
				later("20 minutes", delta({ mc_percent: 50 })),
				later("1 minute", delta({ print_error: 50348044 })),
				later("1 second", delta({ print_error: 0 })),
				later("1 second", delta({ gcode_state: "FAILED", mc_percent: 0 })),
			])

			expect(store.jobs[0]?.outcome).toBe("cancelled")
			expect(gramsBySpool(store.jobs[0])).toEqual({ [whiteId]: 18.64, [supportId]: 4.2 })
		}),
	)
})
