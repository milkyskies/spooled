import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { DesignId } from "../../domain/models/design"
import { FilamentId } from "../../domain/models/filament"
import { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import type { PrintJobRecord, PrintOutcome, PrintPurpose } from "../../domain/models/print-job"
import { Product, ProductId } from "../../domain/models/product"
import { QueueEntryId, QueueEntryRecord, type QueueStatus } from "../../domain/models/queue-entry"
import { Spool, SpoolId, type SpoolStatus } from "../../domain/models/spool"
import { FilamentKey, Grams, PositiveGrams, Sku, Slug, Yen } from "../../domain/models/values"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { type GramsChange, SpoolRepository } from "../../domain/repositories/spool-repository"
import { type NewStockMovement, StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { examplePlate, examplePrintJob, exampleQueueEntry, exampleSpool } from "./example-records"
import { bed, makeFittedLive, makeFittedStore, nozzle } from "./in-memory-fitted"
import { NoPlateVersionsLive, NoSlicedFilesLive } from "./in-memory-plate-versions"
import { RecordPrintJobInput, recordPrintJob, recordReportedPrint } from "./record-print-job"

const sealedId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10")
const nearlyEmptyId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11")

const spool = (id: SpoolId, remainingGrams: number, status: SpoolStatus) =>
	exampleSpool({
		id,
		filamentId: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12"),
		remainingGrams: Grams.make(remainingGrams),
		status,
	})

const clip = new Product({
	id: ProductId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b13"),
	designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b14"),
	sku: Sku.make("CABLE-CLIP-WHITE"),
	name: "Cable clip",
	variant: Option.none(),
	status: "active",
	stockTarget: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const plate = (suffix: string, name: string, quantity: number) =>
	examplePlate({
		id: PlateId.make(`01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`),
		designId: clip.designId,
		designSlug: Slug.make("cable-clip"),
		name,
		outputs: [{ productId: clip.id, productSku: clip.sku, quantity, way: 1 }],
	})

const queued = (
	suffix: string,
	of: PlateRecord,
	fields: { readonly status?: QueueStatus; readonly priority?: number } = {},
) =>
	exampleQueueEntry({
		id: QueueEntryId.make(`01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`),
		plateId: Option.some(of.id),
		plateName: Option.some(of.name),
		designSlug: Option.some(of.designSlug),
		...fields,
	})

const makeStore = (
	books: {
		readonly plates?: ReadonlyArray<PlateRecord>
		readonly entries?: ReadonlyArray<QueueEntryRecord>
	} = {},
) => {
	const jobs: Array<PrintJobRecord> = []
	const movements: Array<NewStockMovement> = []
	const spoolChanges: Array<GramsChange & { readonly spoolId: SpoolId }> = []

	return {
		plates: books.plates ?? [],
		entries: new Map((books.entries ?? []).map((entry) => [entry.id, entry])),
		spools: new Map([
			[sealedId, spool(sealedId, 1000, "sealed")],
			[nearlyEmptyId, spool(nearlyEmptyId, 5, "open")],
		]),
		jobs,
		movements,
		spoolChanges,
	}
}

const direct = nozzle(901, "direct-04", { fits: "left" })
const textured = bed(903, "textured")

const unused = () => Effect.die("not used")

const makeTestLive = (
	store: ReturnType<typeof makeStore>,
	overrides: { readonly findByPrinterJobIdMisses?: number } = {},
) => {
	let nextId = 0
	let misses = overrides.findByPrinterJobIdMisses ?? 0
	const storedAs = (printerJobId: Option.Option<string>) =>
		store.jobs.find(
			(job) =>
				Option.isSome(printerJobId) &&
				Option.getOrUndefined(job.printerJobId) === printerJobId.value,
		)

	return Layer.mergeAll(
		makeFittedLive(makeFittedStore([direct], [textured])),
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-00000000000${++nextId}`),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
		Layer.succeed(DesignRepository, {
			findAll: unused,
			findBySlug: unused,
			insert: unused,
			update: unused,
		}),
		Layer.succeed(ProductRepository, {
			setStockTarget: unused,
			update: unused,
			findAll: unused,
			findBySku: () => Effect.succeedSome(clip),
			insert: unused,
		}),
		NoPlateVersionsLive,
		NoSlicedFilesLive,
		Layer.succeed(PlateRepository, {
			findAll: ({ name }) =>
				Effect.sync(() =>
					store.plates.filter((stored) => name === undefined || stored.name === name),
				),
			findById: (id) =>
				Effect.sync(() => Option.fromNullishOr(store.plates.find((stored) => stored.id === id))),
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
					[...store.entries.values()].filter(
						(entry) => entry.status === "queued" || entry.status === "printing",
					),
				),
			findById: (id) => Effect.sync(() => Option.fromNullishOr(store.entries.get(id))),
			findRuns: unused,
			findLastPurposes: () => Effect.succeed(new Map()),
			insert: unused,
			update: (id, patch) =>
				Effect.sync(() => {
					const current = store.entries.get(id)

					if (current === undefined) return

					store.entries.set(id, new QueueEntryRecord({ ...current, ...patch }))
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
		Layer.succeed(StockRepository, {
			findMovements: unused,
			findStock: unused,
			insert: (added) =>
				Effect.sync(() => {
					store.movements.push(...added)
				}),
		}),
		Layer.succeed(SpoolRepository, {
			findById: () => Effect.die("not used"),
			findAll: unused,
			insert: unused,
			findForUpdate: (id) => Effect.sync(() => Option.fromNullishOr(store.spools.get(id))),
			update: (id, patch) =>
				Effect.sync(() => {
					const current = store.spools.get(id)

					if (current === undefined) return Option.none()

					const updated = new Spool({
						...current,
						status: patch.status ?? current.status,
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
					store.spoolChanges.push({ spoolId: id, ...change })

					return Option.some(updated)
				}),
			findChanges: unused,
		}),
		Layer.succeed(PrintJobRepository, {
			findForUpdate: unused,
			update: unused,
			countPlateRuns: ({ plateIds, forStock }) =>
				Effect.sync(
					() =>
						new Map(
							plateIds.map((plateId) => [
								plateId,
								store.jobs.filter(
									(stored) =>
										stored.outcome === "success" &&
										(stored.purpose === "stock") === forStock &&
										Option.contains(stored.plateId, plateId),
								).length,
							]),
						),
				),
			findAll: unused,
			findById: (id) =>
				Effect.sync(() => Option.fromNullishOr(store.jobs.find((job) => job.id === id))),
			findByPrinterJobId: (printerJobId) =>
				Effect.sync(() => {
					if (misses-- > 0) return Option.none()

					return Option.fromNullishOr(storedAs(Option.some(printerJobId)))
				}),
			insert: (job, filaments, outputs) =>
				Effect.sync(() => {
					if (storedAs(job.printerJobId)) return false

					store.jobs.push(
						examplePrintJob({
							...job,
							designSlug: Option.none(),
							filaments: filaments.map((filament) => ({
								...filament,
								filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
								spoolPriceYen: Yen.make(2400),
								spoolNetGrams: PositiveGrams.make(1000),
							})),
							outputs: outputs.map((output) => ({ ...output, productSku: clip.sku })),
						}),
					)

					return true
				}),
		}),
	)
}

const job = (fields: Partial<typeof RecordPrintJobInput.Encoded>) =>
	Schema.decodeUnknownEffect(RecordPrintJobInput)({
		startedAt: "2026-11-29T10:00:00+09:00",
		outcome: "success",
		purpose: "stock",
		filaments: [{ spoolId: sealedId, grams: 12.34 }],
		...fields,
	})

describe("recordPrintJob", () => {
	it.effect("stores the nozzle and build plate it names and leaves the rest unknown", () => {
		const store = makeStore()

		return Effect.gen(function* () {
			yield* recordPrintJob(
				yield* job({ leftNozzleKey: direct.key, rightNozzleKey: null, bedKey: textured.key }),
			)

			expect(store.jobs[0]).toMatchObject({
				leftNozzleId: Option.some(direct.id),
				rightNozzleId: Option.none(),
				bedId: Option.some(textured.id),
			})
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("takes the grams off each spool, stopping at zero, and opens a sealed spool", () => {
		const store = makeStore()

		return Effect.gen(function* () {
			yield* recordPrintJob(
				yield* job({
					filaments: [
						{ spoolId: sealedId, grams: 12.34 },
						{ spoolId: nearlyEmptyId, grams: 8 },
					],
				}),
			)

			expect(store.spools.get(sealedId)).toMatchObject({ remainingGrams: 987.66, status: "open" })
			expect(store.spools.get(nearlyEmptyId)).toMatchObject({ remainingGrams: 0, status: "open" })
			expect(
				store.spoolChanges.map(({ spoolId, kind, toGrams }) => ({ spoolId, kind, toGrams })),
			).toStrictEqual([
				{ spoolId: sealedId, kind: "printed", toGrams: 987.66 },
				{ spoolId: nearlyEmptyId, kind: "printed", toGrams: 0 },
			])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("stores a printer report sent twice once, deducting and stocking once", () => {
		const store = makeStore()

		return Effect.gen(function* () {
			const report = yield* job({
				printerJobId: "x2d-841",
				outputs: [{ productSku: "CABLE-CLIP-WHITE", quantity: 4 }],
			})
			const first = yield* recordPrintJob(report)
			const second = yield* recordPrintJob(report)

			expect(second.id).toBe(first.id)
			expect(store.jobs).toHaveLength(1)
			expect(store.spools.get(sealedId)?.remainingGrams).toBe(987.66)
			expect(store.spoolChanges).toHaveLength(1)
			expect(store.movements.map((movement) => movement.quantity)).toStrictEqual([4])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	// Two reports arriving together can both find nothing stored, and then only the insert can tell them apart.
	it.effect(
		"deducts nothing when the same report is stored between the lookup and the insert",
		() => {
			const store = makeStore()

			return Effect.gen(function* () {
				const first = yield* recordPrintJob(yield* job({ printerJobId: "x2d-841" }))
				const second = yield* recordPrintJob(yield* job({ printerJobId: "x2d-841" })).pipe(
					Effect.provide(makeTestLive(store, { findByPrinterJobIdMisses: 1 })),
				)

				expect(second.id).toBe(first.id)
				expect(store.spools.get(sealedId)?.remainingGrams).toBe(987.66)
			}).pipe(Effect.provide(makeTestLive(store)))
		},
	)

	it.effect("refuses outputs on a failed job and records nothing", () => {
		const store = makeStore()

		return Effect.gen(function* () {
			const input = yield* job({
				outcome: "failed",
				outputs: [{ productSku: "CABLE-CLIP-WHITE", quantity: 4 }],
			})
			const error = yield* Effect.flip(recordPrintJob(input))

			expect(error._tag).toBe("OutputsRequireSuccessfulJob")
			expect(store.jobs).toHaveLength(0)
			expect(store.spools.get(sealedId)?.remainingGrams).toBe(1000)
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("stocks what the plate prints and marks its first waiting entry done", () => {
		const clips = plate("c1", "clips", 4)
		const later = queued("d1", clips)
		const first = queued("d2", clips, { priority: 5 })
		const store = makeStore({ plates: [clips], entries: [later, first] })

		return Effect.gen(function* () {
			const stored = yield* recordPrintJob(yield* job({ plate: "clips" }))

			expect(store.movements.map((movement) => movement.quantity)).toStrictEqual([4])
			expect(store.entries.get(first.id)).toMatchObject({
				status: "done",
				printJobId: Option.some(stored.id),
			})
			expect(store.entries.get(later.id)?.status).toBe("queued")
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("finishes the printing entry, even with a higher priority one added mid-print", () => {
		const clips = plate("c1", "clips", 4)
		const printing = queued("d1", clips, { status: "printing" })
		const addedMidPrint = queued("d2", clips, { priority: 5 })
		const store = makeStore({ plates: [clips], entries: [printing, addedMidPrint] })

		return Effect.gen(function* () {
			const stored = yield* recordPrintJob(yield* job({ plate: "clips" }))

			expect(store.entries.get(printing.id)).toMatchObject({
				status: "done",
				printJobId: Option.some(stored.id),
			})
			expect(store.entries.get(addedMidPrint.id)?.status).toBe("queued")
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect(
		"leaves the entry of a failed run waiting, back in the queue if it was printing",
		() => {
			const clips = plate("c1", "clips", 4)
			const printing = queued("d1", clips, { status: "printing" })
			const waiting = queued("d2", clips)
			const store = makeStore({ plates: [clips], entries: [printing, waiting] })

			return Effect.gen(function* () {
				yield* recordPrintJob(yield* job({ plate: "clips", outcome: "failed" }))

				expect(store.movements).toStrictEqual([])
				expect([...store.entries.values()].map((entry) => entry.status)).toStrictEqual([
					"queued",
					"queued",
				])
				expect(store.entries.get(printing.id)?.printJobId).toStrictEqual(Option.none())
			}).pipe(Effect.provide(makeTestLive(store)))
		},
	)

	// A printer report names no design, and only a job with one adds to that design's failure share.
	it.effect("gives a failed or cancelled run the design of the plate it matched", () => {
		const store = makeStore({ plates: [plate("c1", "clips", 4)] })

		return Effect.gen(function* () {
			for (const outcome of ["failed", "cancelled"] satisfies Array<PrintOutcome>) {
				const stored = yield* recordPrintJob(yield* job({ plate: "clips", outcome }))

				expect(stored.designId).toStrictEqual(Option.some(clip.designId))
			}
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("stocks an item of two plates only on the run that completes it", () => {
		const store = makeStore({ plates: [plate("c1", "body", 1), plate("c2", "roof", 1)] })
		const stockedBy = (name: string) =>
			Effect.gen(function* () {
				const before = store.movements.length

				yield* recordPrintJob(yield* job({ plate: name }))

				return store.movements.slice(before).reduce((sum, movement) => sum + movement.quantity, 0)
			})

		return Effect.gen(function* () {
			const stocked = yield* Effect.forEach(["body", "body", "roof", "roof", "roof"], stockedBy)

			expect(stocked).toStrictEqual([0, 0, 1, 1, 0])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("puts only a stock run into stock, and keeps the outputs of every run", () => {
		const store = makeStore()

		return Effect.gen(function* () {
			for (const purpose of ["personal", "gift", "test"] satisfies Array<PrintPurpose>) {
				const stored = yield* recordPrintJob(
					yield* job({ purpose, outputs: [{ productSku: "CABLE-CLIP-WHITE", quantity: 4 }] }),
				)

				expect(stored.outputs.map((output) => output.quantity)).toStrictEqual([4])
			}

			expect(store.movements).toStrictEqual([])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("never completes a stock item with a part printed for something else", () => {
		const store = makeStore({ plates: [plate("c1", "body", 1), plate("c2", "roof", 1)] })
		const outputsOf = (name: string, purpose: PrintPurpose) =>
			Effect.gen(function* () {
				const stored = yield* recordPrintJob(yield* job({ plate: name, purpose }))

				return stored.outputs.reduce((sum, output) => sum + output.quantity, 0)
			})

		return Effect.gen(function* () {
			expect(yield* outputsOf("body", "personal")).toBe(0)
			expect(yield* outputsOf("roof", "stock")).toBe(0)
			expect(yield* outputsOf("roof", "gift")).toBe(1)
			expect(yield* outputsOf("body", "stock")).toBe(1)
			expect(store.movements.map((movement) => movement.quantity)).toStrictEqual([1])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("flags a run whose plate name two designs share, and matches neither", () => {
		const clips = plate("c1", "clips", 4)
		const other = new PlateRecord({
			...plate("c2", "clips", 2),
			designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b15"),
			designSlug: Slug.make("hose-clip"),
		})
		const entry = queued("d1", clips)
		const store = makeStore({ plates: [clips, other], entries: [entry] })

		return Effect.gen(function* () {
			const stored = yield* recordPrintJob(yield* job({ plate: "clips" }))

			expect(stored.needsReview).toBe(true)
			expect(store.movements).toStrictEqual([])
			expect(store.entries.get(entry.id)?.status).toBe("queued")
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	describe("a run spooled started", () => {
		const reported = (fields: {
			readonly plate: string
			readonly plateId: Option.Option<PlateId>
			readonly queueEntryId: Option.Option<QueueEntryId>
		}) =>
			job({}).pipe(
				Effect.map(({ purpose: _purpose, leftNozzleKey, rightNozzleKey, bedKey, ...input }) => ({
					...input,
					plate: Option.some(fields.plate),
					source: Option.some("printer" as const),
					setup: {
						leftNozzleId: Option.none(),
						rightNozzleId: Option.none(),
						bedId: Option.none(),
					},
					gramsEstimate: Option.none(),
					advancesQueue: true,
					plateId: fields.plateId,
					queueEntryId: fields.queueEntryId,
					slicedFileId: Option.none(),
					versionId: Option.none(),
					startedOutside: false,
				})),
			)

		it.effect("takes its plate and entry by id, though two designs share the plate's name", () => {
			const clips = plate("c1", "clips", 4)
			const other = new PlateRecord({
				...plate("c2", "clips", 2),
				designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b15"),
				designSlug: Slug.make("hose-clip"),
			})
			const first = queued("d1", other, { priority: 5 })
			const started = new QueueEntryRecord({
				...queued("d2", clips),
				status: "printing",
				purpose: "personal",
			})
			const store = makeStore({ plates: [clips, other], entries: [first, started] })

			return Effect.gen(function* () {
				const stored = yield* recordReportedPrint(
					yield* reported({
						plate: "clips",
						plateId: Option.some(clips.id),
						queueEntryId: Option.some(started.id),
					}),
				)

				expect(stored).toMatchObject({
					needsReview: false,
					plateId: Option.some(clips.id),
					purpose: "personal",
				})
				expect(store.entries.get(started.id)).toMatchObject({
					status: "done",
					printJobId: Option.some(stored.id),
				})
				expect(store.entries.get(first.id)?.status).toBe("queued")
			}).pipe(Effect.provide(makeTestLive(store)))
		})

		it.effect("takes the plate by id over the name the printer gave", () => {
			const clips = plate("c1", "clips", 4)
			const entry = queued("d1", clips)
			const store = makeStore({ plates: [clips], entries: [entry] })

			return Effect.gen(function* () {
				const stored = yield* recordReportedPrint(
					yield* reported({
						plate: "print.gcode",
						plateId: Option.some(clips.id),
						queueEntryId: Option.some(entry.id),
					}),
				)

				expect(stored.plateId).toStrictEqual(Option.some(clips.id))
				expect(store.movements.map((movement) => movement.quantity)).toStrictEqual([4])
				expect(store.entries.get(entry.id)?.status).toBe("done")
			}).pipe(Effect.provide(makeTestLive(store)))
		})

		it.effect("leaves alone an entry that no longer waits", () => {
			const clips = plate("c1", "clips", 4)
			const cancelled = new QueueEntryRecord({ ...queued("d1", clips), status: "cancelled" })
			const waiting = queued("d2", clips)
			const store = makeStore({ plates: [clips], entries: [cancelled, waiting] })

			return Effect.gen(function* () {
				yield* recordReportedPrint(
					yield* reported({
						plate: "clips",
						plateId: Option.some(clips.id),
						queueEntryId: Option.some(cancelled.id),
					}),
				)

				expect(store.entries.get(cancelled.id)?.status).toBe("cancelled")
				expect(store.entries.get(waiting.id)?.status).toBe("queued")
			}).pipe(Effect.provide(makeTestLive(store)))
		})
	})
})
