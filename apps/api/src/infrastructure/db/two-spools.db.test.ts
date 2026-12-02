import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { adjustSpool } from "../../application/use-case/adjust-spool"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { listPrintJobSpoolCharges } from "../../application/use-case/list-print-job-spool-charges"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { UpdatePrintJobInput, updatePrintJob } from "../../application/use-case/update-print-job"
import { Grams } from "../../domain/models/values"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addPlate = decoded(CreatePlateInput, createPlate)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)
const correct = decoded(UpdatePrintJobInput, updatePrintJob)

type Side = "a" | "b"
type Split = Readonly<Partial<Record<Side, number>>>

// One step of a chain on a single print that used 38 g. A split names the grams on each spool, and a weigh puts a spool on the scale.
type Step =
	| { readonly split: Split; readonly keepWeights?: true }
	| { readonly weigh: Side; readonly grams: number }

// What must hold after a step: the weight of each spool, and the grams the print is charged on each.
type Expected = {
	readonly weights: readonly [number, number]
	readonly charged: Split
}

type Chain = {
	readonly name: string
	readonly steps: ReadonlyArray<readonly [Step, Expected]>
}

const chains: ReadonlyArray<Chain> = [
	{
		name: "a print moves part of its grams to a second spool and back",
		steps: [
			[{ split: { a: 20, b: 18 } }, { weights: [980, 982], charged: { a: 20, b: 18 } }],
			[{ split: { a: 38 } }, { weights: [962, 1000], charged: { a: 38 } }],
		],
	},
	{
		name: "the grams of the second spool change, and the first spool is left alone",
		steps: [
			[{ split: { a: 20, b: 18 } }, { weights: [980, 982], charged: { a: 20, b: 18 } }],
			[{ split: { a: 20, b: 25 } }, { weights: [980, 975], charged: { a: 20, b: 25 } }],
		],
	},
	{
		name: "the first spool leaves the print and the second takes all of it",
		steps: [
			[{ split: { a: 20, b: 18 } }, { weights: [980, 982], charged: { a: 20, b: 18 } }],
			[{ split: { b: 38 } }, { weights: [1000, 962], charged: { b: 38 } }],
		],
	},
	{
		name: "a weighed spool is charged only for what changes after the weighing",
		steps: [
			[{ split: { a: 20, b: 18 } }, { weights: [980, 982], charged: { a: 20, b: 18 } }],
			[
				{ weigh: "b", grams: 900 },
				{ weights: [980, 900], charged: { a: 20, b: 18 } },
			],
			[{ split: { a: 20, b: 10 } }, { weights: [980, 908], charged: { a: 20, b: 10 } }],
		],
	},
	{
		name: "a split saved with the weights kept charges the print and leaves both spools",
		steps: [
			[
				{ split: { a: 20, b: 18 }, keepWeights: true },
				{ weights: [962, 1000], charged: { a: 20, b: 18 } },
			],
		],
	},
	{
		name: "a split that changes nothing writes nothing twice",
		steps: [
			[{ split: { a: 38 } }, { weights: [962, 1000], charged: { a: 38 } }],
			[{ split: { a: 38 } }, { weights: [962, 1000], charged: { a: 38 } }],
		],
	},
]

const setUp = Effect.gen(function* () {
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
	const a = yield* buySpool(purchase)
	const b = yield* buySpool(purchase)

	yield* addPlate({
		designSlug: "hooks",
		name: "pair",
		outputs: [],
		filaments: [{ filamentKey: "petg-white", grams: 38 }],
	})

	const job = yield* recordJob({
		startedAt: "2026-12-01T10:00:00Z",
		plate: "pair",
		outcome: "failed",
		purpose: "test",
		filaments: [{ spoolId: a.id, grams: 38 }],
	})

	return { job, a, b }
})

const weights = Effect.gen(function* () {
	const spools = yield* SpoolRepository
	const found = yield* spools.findAll({})

	return found.toSorted((x, y) => x.id.localeCompare(y.id)).map((spool) => spool.remainingGrams)
})

describe.skipIf(Option.isNone(testDatabaseUrl))("two spools in one print, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		for (const chain of chains) {
			it.effect(chain.name, () =>
				Effect.gen(function* () {
					const { job, a, b } = yield* setUp
					const ids = { a: a.id, b: b.id }
					// The spool rows come back in id order, which the weights follow.
					const order = [a.id, b.id].toSorted((x, y) => x.localeCompare(y))
					const place = (weightsInOrder: ReadonlyArray<number>) =>
						[a.id, b.id].map((id) => weightsInOrder[order.indexOf(id)] ?? 0)

					for (const [step, expected] of chain.steps) {
						if ("split" in step) {
							const seen = yield* getPrintJob({ id: job.id })

							yield* correct({
								id: job.id,
								seenUpdatedAt: seen.updatedAt.toISOString(),
								filaments: Object.entries(step.split).map(([side, grams]) => ({
									spoolId: side === "a" ? ids.a : ids.b,
									grams,
								})),
								...(step.keepWeights ? { changeSpoolWeights: false } : {}),
							})
						} else {
							yield* adjustSpool({ id: ids[step.weigh], remainingGrams: Grams.make(step.grams) })
						}

						expect(place(yield* weights)).toStrictEqual([...expected.weights])

						// Each spool appears once among the charges, and nothing is charged twice.
						const charges = yield* listPrintJobSpoolCharges({ id: job.id })
						const stored = yield* getPrintJob({ id: job.id })
						const grams = (id: string) =>
							stored.filaments.find((filament) => filament.spoolId === id)?.grams

						expect(new Set(charges.map((charge) => charge.spoolId)).size).toBe(charges.length)
						expect(grams(ids.a)).toBe(expected.charged.a)
						expect(grams(ids.b)).toBe(expected.charged.b)
					}
				}),
			)
		}
	})
})
