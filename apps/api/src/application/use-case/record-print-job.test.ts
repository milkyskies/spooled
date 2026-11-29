import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { DesignId } from "../../domain/models/design"
import { FilamentId } from "../../domain/models/filament"
import { PrintJobRecord } from "../../domain/models/print-job"
import { Product, ProductId } from "../../domain/models/product"
import { Spool, SpoolId, type SpoolStatus } from "../../domain/models/spool"
import {
	CalendarDate,
	FilamentKey,
	Grams,
	PositiveGrams,
	Sku,
	Yen,
} from "../../domain/models/values"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { type NewStockMovement, StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { RecordPrintJobInput, recordPrintJob } from "./record-print-job"

const sealedId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10")
const nearlyEmptyId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11")

const spool = (id: SpoolId, remainingGrams: number, status: SpoolStatus) =>
	new Spool({
		id,
		filamentId: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12"),
		shop: "Amazon",
		purchasedOn: CalendarDate.make("2026-11-20"),
		priceYen: Yen.make(2400),
		netGrams: PositiveGrams.make(1000),
		remainingGrams: Grams.make(remainingGrams),
		status,
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const clip = new Product({
	id: ProductId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b13"),
	designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b14"),
	sku: Sku.make("CABLE-CLIP-WHITE"),
	name: "Cable clip",
	variant: Option.none(),
	status: "active",
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const makeStore = () => {
	const jobs: Array<PrintJobRecord> = []
	const movements: Array<NewStockMovement> = []

	return {
		spools: new Map([
			[sealedId, spool(sealedId, 1000, "sealed")],
			[nearlyEmptyId, spool(nearlyEmptyId, 5, "open")],
		]),
		jobs,
		movements,
	}
}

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
			findAll: unused,
			findBySku: () => Effect.succeedSome(clip),
			insert: unused,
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
			findAll: unused,
			insert: unused,
			findForUpdate: (id) => Effect.sync(() => Option.fromNullishOr(store.spools.get(id))),
			update: (id, patch) =>
				Effect.sync(() => {
					const current = store.spools.get(id)

					if (current === undefined) return Option.none()

					const updated = new Spool({
						...current,
						remainingGrams: patch.remainingGrams ?? current.remainingGrams,
						status: patch.status ?? current.status,
					})
					store.spools.set(id, updated)

					return Option.some(updated)
				}),
		}),
		Layer.succeed(PrintJobRepository, {
			findAll: unused,
			findById: (id) =>
				Effect.sync(() => Option.fromNullishOr(store.jobs.find((job) => job.id === id))),
			findByPrinterJobId: (printerJobId) =>
				Effect.sync(() => {
					if (misses-- > 0) return Option.none()

					return Option.fromNullishOr(storedAs(Option.some(printerJobId)))
				}),
			insert: (job, filaments) =>
				Effect.sync(() => {
					if (storedAs(job.printerJobId)) return false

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
							createdAt: new Date(0),
							updatedAt: new Date(0),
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
})
