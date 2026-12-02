import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option, Result } from "effect"
import { AdjustSpoolInput, adjustSpool } from "../../application/use-case/adjust-spool"
import {
	CorrectSpoolPurchaseInput,
	correctSpoolPurchase,
	previewSpoolPurchase,
} from "../../application/use-case/correct-spool-purchase"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { getCashTotal } from "../../application/use-case/get-cash-total"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { getYearReport } from "../../application/use-case/get-year-report"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)
const adjust = decoded(AdjustSpoolInput, adjustSpool)
const correct = decoded(CorrectSpoolPurchaseInput, correctSpoolPurchase)
const preview = decoded(CorrectSpoolPurchaseInput, previewSpoolPurchase)

const bought = {
	shop: "Amazon",
	purchasedOn: "2025-12-30",
	priceYen: 1980,
	netGrams: 1000,
}

// A 1000 g spool bought in 2025 for 1980 yen, and a print that took 100 g of it.
const spoolWithPrint = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "hooks", name: "Hooks" })
	yield* addFilament({
		key: "petg-white",
		productLine: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
	})

	const spool = yield* buySpool({ filamentKey: "petg-white", ...bought })
	const job = yield* recordJob({
		startedAt: "2026-12-01T10:00:00Z",
		finishedAt: "2026-12-01T12:00:00Z",
		plate: "pair",
		outcome: "success",
		purpose: "personal",
		source: "manual",
		filaments: [{ spoolId: spool.id, grams: 100 }],
	})

	return { spool, job }
})

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"correcting a spool purchase, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("moves the cost of a recorded print, the cash total and the year report", () =>
				Effect.gen(function* () {
					const { spool, job } = yield* spoolWithPrint
					const before = yield* getPrintJob({ id: job.id })
					const result = yield* correct({ id: spool.id, replaces: bought, priceYen: 2980 })
					const after = yield* getPrintJob({ id: job.id })
					const cash = yield* getCashTotal({})
					const year = yield* getYearReport({ year: 2025 })

					expect(before.filamentCostYen).toBe(198)
					expect(after.filamentCostYen).toBe(298)
					expect(result.effect).toMatchObject({
						printCount: 1,
						costChangeYen: 100,
						cashOutChangeYen: 1000,
					})
					expect(result.effect.years).toEqual([
						{ year: 2025, spoolPurchasesChangeYen: 1000, closed: true },
					])
					expect(cash.outYen).toBe(2980)
					expect(year.spoolPurchasesYen).toBe(2980)
				}),
			)

			it.effect("previews the same effect it then saves", () =>
				Effect.gen(function* () {
					const { spool } = yield* spoolWithPrint
					const change = { id: spool.id, replaces: bought, priceYen: 1480, netGrams: 950 }
					const previewed = yield* preview(change)
					const saved = yield* correct(change)

					expect(saved.effect).toEqual(previewed)
				}),
			)

			it.effect("saves nothing when the values are the same", () =>
				Effect.gen(function* () {
					const { spool } = yield* spoolWithPrint
					const stored = yield* SpoolRepository.use((spools) => spools.findById(spool.id))
					const result = yield* correct({ id: spool.id, replaces: bought, priceYen: 1980 })

					expect(Option.map(stored, (found) => found.updatedAt)).toEqual(
						Option.some(result.spool.updatedAt),
					)
					expect(result.effect.costChangeYen).toBe(0)
				}),
			)

			it.effect("refuses the second of two corrections and shows the current figures", () =>
				Effect.gen(function* () {
					const { spool } = yield* spoolWithPrint

					yield* correct({ id: spool.id, replaces: bought, priceYen: 2980 })

					const second = yield* Effect.result(
						correct({ id: spool.id, replaces: bought, priceYen: 2480 }),
					)

					expect(Result.isFailure(second)).toBe(true)
					expect(second).toMatchObject({
						failure: { _tag: "SpoolPurchaseChanged", current: { priceYen: 2980 } },
					})
				}),
			)

			it.effect("accepts a repeated tap as nothing to change", () =>
				Effect.gen(function* () {
					const { spool } = yield* spoolWithPrint

					yield* correct({ id: spool.id, replaces: bought, priceYen: 2980 })

					const again = yield* correct({ id: spool.id, replaces: bought, priceYen: 2980 })

					expect(again.spool.priceYen).toBe(2980)
					expect(again.effect.costChangeYen).toBe(0)
				}),
			)

			it.effect("refuses net grams below the grams recorded as left", () =>
				Effect.gen(function* () {
					const { spool } = yield* spoolWithPrint
					const refused = yield* Effect.result(
						correct({ id: spool.id, replaces: bought, netGrams: 500 }),
					)

					expect(refused).toMatchObject({
						failure: { _tag: "NetGramsBelowRemaining", netGrams: 500, remainingGrams: 900 },
					})
				}),
			)

			it.effect("saves a price alone on a spool weighed above its net grams", () =>
				Effect.gen(function* () {
					const { spool } = yield* spoolWithPrint

					yield* adjust({ id: spool.id, remainingGrams: 1012 })

					const result = yield* correct({ id: spool.id, replaces: bought, priceYen: 2980 })

					expect(result.spool).toMatchObject({ priceYen: 2980, remainingGrams: 1012 })
				}),
			)

			it.effect("moves the purchase into another year when the date changes", () =>
				Effect.gen(function* () {
					const { spool } = yield* spoolWithPrint

					yield* correct({ id: spool.id, replaces: bought, purchasedOn: "2026-01-02" })

					expect((yield* getYearReport({ year: 2025 })).spoolPurchasesYen).toBe(0)
					expect((yield* getYearReport({ year: 2026 })).spoolPurchasesYen).toBe(1980)
				}),
			)
		})
	},
)
