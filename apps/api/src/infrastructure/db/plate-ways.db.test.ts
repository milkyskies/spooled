import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { listOwedPrints } from "../../application/use-case/list-owed-prints"
import { planQueue } from "../../application/use-case/plan-queue"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import { UpdatePlateInput, updatePlate } from "../../application/use-case/update-plate"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const addProduct = decoded(CreateProductInput, createProduct)
const addPlate = decoded(CreatePlateInput, createPlate)
const changePlate = decoded(UpdatePlateInput, updatePlate)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const inStock = Effect.gen(function* () {
	const stock = yield* StockRepository
	const rows = yield* stock.findStock({})

	return rows.reduce((sum, row) => sum + row.quantity, 0)
})

// A hook is made from one big plate of four, or from a body and a lid.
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
	yield* addProduct({ designSlug: "hooks", sku: "HOOK", name: "Hook", stockTarget: 4 })

	const grams = [{ filamentKey: "petg-white", grams: 10 }]

	yield* addPlate({
		designSlug: "hooks",
		name: "big",
		outputs: [{ productSku: "HOOK", quantity: 4 }],
		filaments: grams,
	})
	yield* addPlate({
		designSlug: "hooks",
		name: "body",
		outputs: [{ productSku: "HOOK", quantity: 1, way: 2 }],
		filaments: grams,
	})
	yield* addPlate({
		designSlug: "hooks",
		name: "lid",
		outputs: [{ productSku: "HOOK", quantity: 1, way: 2 }],
		filaments: grams,
	})
})

const run = (plate: string) =>
	recordJob({
		startedAt: "2026-12-01T10:00:00Z",
		plate,
		outcome: "success",
		purpose: "stock",
		filaments: [],
	})

const quantityOf = (job: { readonly outputs: ReadonlyArray<{ readonly quantity: number }> }) =>
	job.outputs.reduce((sum, output) => sum + output.quantity, 0)

describe.skipIf(Option.isNone(testDatabaseUrl))("alternative plates, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("counts each way apart, and a plate of one way never completes the other", () =>
			Effect.gen(function* () {
				yield* setUp

				const body = yield* run("body")
				const big = yield* run("big")
				const lid = yield* run("lid")

				expect([body, big, lid].map(quantityOf)).toStrictEqual([0, 4, 1])
				expect(yield* inStock).toBe(5)
				expect(quantityOf(yield* getPrintJob({ id: lid.id }))).toBe(1)
			}),
		)

		it.effect(
			"keeps the start of a set the plate stays in when it moves another product between ways",
			() =>
				Effect.gen(function* () {
					yield* setUp
					yield* addProduct({ designSlug: "hooks", sku: "CAP", name: "Cap" })

					const plates = yield* PlateRepository
					const [pair] = yield* plates.findAll({ name: "lid" })

					if (pair === undefined) return yield* Effect.die("the lid plate is missing")

					yield* changePlate({
						id: pair.id,
						outputs: [
							{ productSku: "CAP", quantity: 1 },
							{ productSku: "HOOK", quantity: 1, way: 2 },
						],
					})
					yield* changePlate({
						id: pair.id,
						outputs: [
							{ productSku: "CAP", quantity: 1, way: 2 },
							{ productSku: "HOOK", quantity: 1, way: 2 },
						],
					})

					const [after] = yield* plates.findAll({ name: "lid" })
					const joined = (sku: string) =>
						after?.outputs.find((output) => output.productSku === sku)?.joinedAt

					expect(joined("HOOK")).toBeUndefined()
					expect(joined("CAP")).toBeInstanceOf(Date)
				}),
		)

		it.effect("plans the first way when none is under way", () =>
			Effect.gen(function* () {
				yield* setUp

				const plan = yield* planQueue()

				expect(plan.added.map((entry) => entry.plateName)).toStrictEqual([Option.some("big")])
			}),
		)

		it.effect("plans the rest of the way that has a part printed", () =>
			Effect.gen(function* () {
				yield* setUp
				yield* run("body")

				const plan = yield* planQueue()

				// Four hooks need four bodies and four lids, and one body is printed.
				const names = plan.added
					.map((entry) => Option.getOrElse(entry.plateName, () => ""))
					.toSorted()

				expect(names).toStrictEqual(["body", "body", "body", "lid", "lid", "lid", "lid"])
			}),
		)

		it.effect("shows what is owed without queueing it, and nothing once it is queued", () =>
			Effect.gen(function* () {
				yield* setUp

				const owed = yield* listOwedPrints()
				const again = yield* listOwedPrints()
				const queued = yield* planQueue()
				const after = yield* listOwedPrints()

				expect(owed.runs.map((run) => run.plateName)).toStrictEqual(["big"])
				expect(again).toStrictEqual(owed)
				expect(queued.added).toHaveLength(owed.runs.length)
				expect(after.runs).toStrictEqual([])
			}),
		)
	})
})
