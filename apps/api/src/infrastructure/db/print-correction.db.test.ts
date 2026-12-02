import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option, Result } from "effect"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { adjustSpool } from "../../application/use-case/adjust-spool"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { listPrintJobEdits } from "../../application/use-case/list-print-job-edits"
import { listPrintJobSpoolCharges } from "../../application/use-case/list-print-job-spool-charges"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { UpdatePrintJobInput, updatePrintJob } from "../../application/use-case/update-print-job"
import type { CorrectedPrintJob } from "../../domain/models/print-job-edit"
import type { SpoolId } from "../../domain/models/spool"
import { Grams } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import { PrintJobEditRepository } from "../../domain/repositories/print-job-edit-repository"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { CurrentActor } from "../../domain/services/current-actor"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addProduct = decoded(CreateProductInput, createProduct)
const addPlate = decoded(CreatePlateInput, createPlate)
const queueRun = decoded(AddQueueEntryInput, addQueueEntry)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)
const correct = decoded(UpdatePrintJobInput, updatePrintJob)

// Two spools of 1000 g, and a stock print of two hooks that used 38 g of the first.
const recordedPrint = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "hooks", name: "Hooks" })
	yield* addFilament({
		key: "petg-white",
		productLine: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
	})

	const purchase = {
		filamentKey: "petg-white",
		shop: "Amazon",
		purchasedOn: "2026-11-20",
		priceYen: 2000,
		netGrams: 1000,
	}
	const first = yield* buySpool(purchase)
	const second = yield* buySpool(purchase)

	yield* addProduct({ designSlug: "hooks", sku: "HOOK", name: "Hook", stockTarget: 2 })
	yield* addPlate({
		designSlug: "hooks",
		name: "pair",
		outputs: [{ productSku: "HOOK", quantity: 2 }],
		filaments: [{ filamentKey: "petg-white", grams: 38 }],
	})

	const report = {
		startedAt: "2026-12-01T10:00:00Z",
		finishedAt: "2026-12-01T12:00:00Z",
		minutes: 120,
		plate: "pair",
		outcome: "success" as const,
		purpose: "stock" as const,
		source: "printer" as const,
		printerJobId: "printer-1",
		needsReview: true,
		reviewNote: "The spool is a guess.",
		filaments: [{ spoolId: first.id, grams: 38 }],
	}
	const job = yield* recordJob(report)

	return { job, report, first, second }
})

const seen = (job: { readonly id: string; readonly updatedAt: Date }) => ({
	id: job.id,
	seenUpdatedAt: job.updatedAt.toISOString(),
})

const weights = Effect.gen(function* () {
	const spools = yield* SpoolRepository
	const found = yield* spools.findAll({})

	return found.toSorted((a, b) => a.id.localeCompare(b.id)).map((spool) => spool.remainingGrams)
})

const hooksInStock = Effect.gen(function* () {
	const stock = yield* StockRepository
	const rows = yield* stock.findStock({})

	return rows.map((row) => row.quantity)
})

const everything = (id: Parameters<typeof getPrintJob>[0]["id"]) =>
	Effect.all({
		job: getPrintJob({ id }),
		weights,
		stock: hooksInStock,
		history: listPrintJobEdits({ id }),
	})

const noticesOf = (job: CorrectedPrintJob) =>
	Option.match(job.edit, { onNone: () => [], onSome: (edit) => edit.notices })

const noWeights: ReadonlyArray<number | undefined> = []

// Sets a spool's grams without settling its prints, as a print recorded on a short spool leaves it.
const setGrams = (id: SpoolId, grams: number) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository

		yield* spools.changeGrams(id, {
			kind: "adjusted",
			toGrams: Grams.make(grams),
			at: new Date("2026-12-01T12:30:00Z"),
			actor: "test",
			reason: Option.none(),
			printJobId: Option.none(),
		})
	})

describe.skipIf(Option.isNone(testDatabaseUrl))("correcting a print, against Postgres", () => {
	// The tests share one database, so they run one at a time.
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("stores every corrected field and replaces the spools used", () =>
			Effect.gen(function* () {
				const { job, second } = yield* recordedPrint
				const changed = yield* correct({
					...seen(job),
					startedAt: "2026-12-01T09:30:00Z",
					finishedAt: null,
					minutes: null,
					outcome: "failed",
					purpose: "test",
					failureReason: "Warped.",
					notes: "Brim next time.",
					needsReview: false,
					filaments: [{ spoolId: second.id, grams: 12.345 }],
				})

				expect(changed).toMatchObject({
					startedAt: new Date("2026-12-01T09:30:00Z"),
					finishedAt: Option.none(),
					minutes: Option.none(),
					outcome: "failed",
					purpose: "test",
					failureReason: Option.some("Warped."),
					notes: Option.some("Brim next time."),
					needsReview: false,
					reviewNote: Option.some("The spool is a guess."),
					outputs: [],
					filaments: [{ spoolId: second.id, grams: 12.35 }],
				})
				expect(yield* weights).toStrictEqual([1000, 987.65])
				expect(yield* hooksInStock).toStrictEqual([0])
				expect(changed.updatedAt.getTime()).toBeGreaterThan(job.updatedAt.getTime())

				const cleared = yield* correct({ ...seen(changed), failureReason: null, notes: null })

				expect([cleared.failureReason, cleared.notes]).toStrictEqual([Option.none(), Option.none()])
				expect(cleared.filaments).toStrictEqual(changed.filaments)
			}),
		)

		it.effect("reads the history back as it was saved, newest first, and restores the items", () =>
			Effect.gen(function* () {
				const { job, first } = yield* recordedPrint
				const failed = yield* correct({
					...seen(job),
					outcome: "failed",
					finishedAt: "2026-12-01T11:00:00Z",
					filaments: [{ spoolId: first.id, grams: 20 }],
				}).pipe(Effect.provideService(CurrentActor, { name: "owner-app" }))
				const fine = yield* correct({ ...seen(failed), outcome: "success" })
				const history = yield* listPrintJobEdits({ id: job.id })

				expect(history).toStrictEqual([
					Option.getOrThrow(fine.edit),
					Option.getOrThrow(failed.edit),
				])
				expect(history.map((edit) => edit.actor)).toStrictEqual(["local", "owner-app"])
				expect(fine.outputs).toStrictEqual(job.outputs)
				expect(yield* hooksInStock).toStrictEqual([2])
				expect(yield* weights).toStrictEqual([980, 1000])
			}),
		)

		it.effect("lists what the job took from each spool, also from one it no longer uses", () =>
			Effect.gen(function* () {
				const { job, first, second } = yield* recordedPrint

				yield* correct({ ...seen(job), filaments: [{ spoolId: second.id, grams: 1200 }] })

				const charges = yield* listPrintJobSpoolCharges({ id: job.id })

				expect(charges.toSorted((a, b) => a.spoolId.localeCompare(b.spoolId))).toStrictEqual([
					{ spoolId: first.id, takenGrams: 0, ceilingGrams: 1000 },
					{ spoolId: second.id, takenGrams: 1000, ceilingGrams: 1000 },
				])
			}),
		)

		it.effect("changes nothing at all when one write of the correction fails", () =>
			Effect.gen(function* () {
				const { job, second } = yield* recordedPrint
				const before = yield* everything(job.id)
				const edits = yield* PrintJobEditRepository
				// The history is the last write, so the job, the stock and the spools are written before it fails.
				const error = yield* correct({
					...seen(job),
					outcome: "failed",
					filaments: [{ spoolId: second.id, grams: 50 }],
				}).pipe(
					Effect.provideService(PrintJobEditRepository, {
						...edits,
						insert: () => Effect.fail(new DbError({ cause: "the disk is full" })),
					}),
					Effect.flip,
				)

				expect(error._tag).toBe("DbError")
				expect(yield* everything(job.id)).toStrictEqual(before)
			}),
		)

		it.effect("saves one of two corrections made at the same moment from the same reading", () =>
			Effect.gen(function* () {
				const { job, first } = yield* recordedPrint
				const save = (grams: number) =>
					correct({ ...seen(job), filaments: [{ spoolId: first.id, grams }] }).pipe(Effect.result)
				const results = yield* Effect.all([save(41), save(50)], { concurrency: 2 })

				expect(results.filter(Result.isSuccess)).toHaveLength(1)
				expect(results.filter(Result.isFailure).map((result) => result.failure)).toMatchObject([
					{ _tag: "PrintJobChanged" },
				])

				const after = yield* everything(job.id)

				expect(after.history).toHaveLength(1)
				expect(after.weights[0]).toBe(1000 - (after.job.filaments[0]?.grams ?? 0))
			}),
		)

		it.effect("remembers that a recording found less on the spool than the print used", () =>
			Effect.gen(function* () {
				const { first } = yield* recordedPrint

				yield* setGrams(first.id, 5)

				const short = yield* recordJob({
					startedAt: "2026-12-01T13:00:00Z",
					outcome: "failed",
					purpose: "test",
					filaments: [{ spoolId: first.id, grams: 38 }],
				})
				const steps = yield* Effect.reduce(
					[20, 38, 2, 38],
					() => ({ job: short, weights: noWeights }),
					(state, grams) =>
						correct({ ...seen(state.job), filaments: [{ spoolId: first.id, grams }] }).pipe(
							Effect.flatMap((job) =>
								weights.pipe(Effect.map(([left]) => ({ job, weights: [...state.weights, left] }))),
							),
						),
				)

				// The print really took 5 g, so only a smaller figure than that gives anything back.
				expect(steps.weights).toStrictEqual([0, 0, 3, 0])
			}),
		)

		it.effect("remembers what a spool really got back after it left the print", () =>
			Effect.gen(function* () {
				const { job, first, second } = yield* recordedPrint

				yield* setGrams(first.id, 990)

				const moved = yield* correct({
					...seen(job),
					filaments: [{ spoolId: second.id, grams: 38 }],
				})

				expect(yield* weights).toStrictEqual([1000, 962])

				yield* correct({ ...seen(moved), filaments: [{ spoolId: first.id, grams: 38 }] })

				expect(yield* weights).toStrictEqual([990, 1000])
			}),
		)

		it.effect("counts from a weighed weight, for every print that used the spool", () =>
			Effect.gen(function* () {
				const { job, first } = yield* recordedPrint
				const weigh = (remainingGrams: number) =>
					adjustSpool({ id: first.id, remainingGrams: Grams.make(remainingGrams) })
				const change = (print: Parameters<typeof seen>[0], grams: number) =>
					correct({ ...seen(print), filaments: [{ spoolId: first.id, grams }] })

				yield* weigh(10)

				// Finds 10 g on the spool, so 28 g of it stay held back.
				const short = yield* recordJob({
					startedAt: "2026-12-01T13:00:00Z",
					outcome: "failed",
					purpose: "test",
					filaments: [{ spoolId: first.id, grams: 38 }],
				})

				yield* weigh(990)
				yield* change(job, 10)

				expect((yield* weights)[0]).toBe(1000)

				yield* weigh(500)
				yield* change(short, 39)

				expect((yield* weights)[0]).toBe(499)

				const earlier = yield* getPrintJob({ id: job.id })

				yield* change(earlier, 11)

				expect((yield* weights)[0]).toBe(498)
			}),
		)

		it.effect("settles a spool that has left the print at nothing taken", () =>
			Effect.gen(function* () {
				const { job, first, second } = yield* recordedPrint
				const weigh = (remainingGrams: number) =>
					adjustSpool({ id: first.id, remainingGrams: Grams.make(remainingGrams) })

				yield* weigh(990)

				const moved = yield* correct({
					...seen(job),
					filaments: [{ spoolId: second.id, grams: 38 }],
				})

				yield* weigh(800)
				yield* correct({ ...seen(moved), filaments: [{ spoolId: first.id, grams: 38 }] })

				expect((yield* weights)[0]).toBe(762)
			}),
		)

		it.effect("keeps the old weight when what the prints took cannot be settled", () =>
			Effect.gen(function* () {
				const { first } = yield* recordedPrint
				const charges = yield* SpoolChargeRepository
				const before = yield* weights
				const error = yield* adjustSpool({ id: first.id, remainingGrams: Grams.make(500) }).pipe(
					Effect.provideService(SpoolChargeRepository, {
						...charges,
						settle: () => Effect.fail(new DbError({ cause: "the disk is full" })),
					}),
					Effect.flip,
				)

				expect(error._tag).toBe("DbError")
				expect(yield* weights).toStrictEqual(before)
			}),
		)

		it.effect("comes back to the same weight when another print was recorded in between", () =>
			Effect.gen(function* () {
				const { job, first } = yield* recordedPrint

				yield* adjustSpool({ id: first.id, remainingGrams: Grams.make(990) })

				const lowered = yield* correct({
					...seen(job),
					filaments: [{ spoolId: first.id, grams: 10 }],
				})

				yield* recordJob({
					startedAt: "2026-12-01T13:00:00Z",
					outcome: "failed",
					purpose: "test",
					filaments: [{ spoolId: first.id, grams: 100 }],
				})
				yield* correct({ ...seen(lowered), filaments: [{ spoolId: first.id, grams: 38 }] })

				expect((yield* weights)[0]).toBe(890)
			}),
		)

		it.effect("says the queue was left alone only for a print that moved it", () =>
			Effect.gen(function* () {
				const { job, report } = yield* recordedPrint
				const unqueued = yield* correct({ ...seen(job), outcome: "failed" })

				expect(noticesOf(unqueued)).toStrictEqual([])

				yield* queueRun({
					plateId: Option.getOrThrow(job.plateId),
					purpose: "stock",
					printAnyway: true,
				})

				const unmoved = yield* correct({ ...seen(unqueued), outcome: "cancelled" })

				expect(noticesOf(unmoved)).toStrictEqual([])

				const stopped = yield* recordJob({
					...report,
					printerJobId: "printer-2",
					outcome: "failed",
				})
				const finished = yield* recordJob({ ...report, printerJobId: "printer-3" })
				const notices = [{ _tag: "QueueUnchanged" }]

				expect(noticesOf(yield* correct({ ...seen(stopped), outcome: "cancelled" }))).toStrictEqual(
					notices,
				)
				expect(noticesOf(yield* correct({ ...seen(finished), outcome: "failed" }))).toStrictEqual(
					notices,
				)
			}),
		)

		it.effect("stops calling corrected grams an estimate", () =>
			Effect.gen(function* () {
				const { job, first } = yield* recordedPrint
				const db = yield* makeWithDefaults()

				yield* db.execute(sql`update print_job set grams_estimate = 'plate' where id = ${job.id}`)

				const estimated = yield* getPrintJob({ id: job.id })

				expect(estimated.gramsEstimate).toStrictEqual(Option.some("plate"))

				yield* correct({ ...seen(estimated), filaments: [{ spoolId: first.id, grams: 41 }] })

				const after = yield* everything(job.id)

				expect(after.job.gramsEstimate).toStrictEqual(Option.none())
				expect(after.history[0]?.changes).toContainEqual({
					field: "gramsEstimate",
					from: Option.some("plate"),
					to: Option.none(),
				})
			}),
		)

		it.effect(
			"refuses to change a run recorded before the product gained a plate, and books nothing",
			() =>
				Effect.gen(function* () {
					const { first } = yield* recordedPrint

					yield* addProduct({ designSlug: "hooks", sku: "BOX", name: "Box", stockTarget: 1 })

					const plate = (name: string) =>
						addPlate({
							designSlug: "hooks",
							name,
							outputs: [{ productSku: "BOX", quantity: 1 }],
							filaments: [{ filamentKey: "petg-white", grams: 10 }],
						})
					const run = (name: string, outcome: "success" | "failed") =>
						recordJob({
							startedAt: "2026-12-01T14:00:00Z",
							plate: name,
							outcome,
							purpose: "stock",
							filaments: [{ spoolId: first.id, grams: 10 }],
						})

					yield* plate("body")

					// Recorded before the lid existed, so it can never complete a box.
					const early = yield* run("body", "failed")

					yield* plate("lid")

					yield* run("body", "success")
					yield* run("lid", "success")

					const stored = yield* hooksInStock
					const refusal = yield* Effect.flip(correct({ ...seen(early), outcome: "success" }))

					expect(refusal._tag).toBe("SetResultLocked")
					expect(yield* hooksInStock).toStrictEqual(stored)
				}),
		)

		it.effect("keeps the correction when the printer reports the same end again", () =>
			Effect.gen(function* () {
				const { job, report, first } = yield* recordedPrint

				yield* correct({
					...seen(job),
					outcome: "failed",
					filaments: [{ spoolId: first.id, grams: 20 }],
				})

				const corrected = yield* everything(job.id)
				const again = yield* recordJob(report)

				expect(again.id).toBe(job.id)
				expect(again.outcome).toBe("failed")
				expect(yield* everything(job.id)).toStrictEqual(corrected)
			}),
		)
	})
})
