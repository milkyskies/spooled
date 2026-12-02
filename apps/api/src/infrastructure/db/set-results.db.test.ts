import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { listPrintJobEdits } from "../../application/use-case/list-print-job-edits"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import {
	RecordStockMovementInput,
	recordStockMovement,
} from "../../application/use-case/record-stock-movement"
import { UpdatePrintJobInput, updatePrintJob } from "../../application/use-case/update-print-job"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addProduct = decoded(CreateProductInput, createProduct)
const addPlate = decoded(CreatePlateInput, createPlate)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)
const correct = decoded(UpdatePrintJobInput, updatePrintJob)
const moveStock = decoded(RecordStockMovementInput, recordStockMovement)

type Outcome = "success" | "failed" | "cancelled"
type Plate = "body" | "lid"

// One step of a chain. A run is recorded in the order the steps stand, and a result is changed on a run named by its position among the runs (1 is the first run recorded).
type Step =
	| { readonly run: Plate; readonly outcome: Outcome; readonly purpose?: "stock" | "test" }
	| { readonly set: number; readonly outcome?: Outcome; readonly purpose?: "stock" | "test" }
	| { readonly sell: number }

// What must hold after a step: the items in stock, and the items each run holds, by position. A run left out holds none. `refused` means the step is refused, and nothing changed.
type Expected = {
	readonly stock: number
	readonly held: Readonly<Record<number, number>>
	readonly refused?: "StockAlreadyGone"
}

type Chain = {
	readonly name: string
	readonly steps: ReadonlyArray<readonly [Step, Expected]>
}

const ok = (run: Plate) => ({ run, outcome: "success" as const })
const bad = (run: Plate) => ({ run, outcome: "failed" as const })

// A hook is made from a body and a lid. Each complete pair is one hook, and the run that completes the pair holds it.
const chains: ReadonlyArray<Chain> = [
	{
		name: "a pair, then the first part fails by mistake and is restored",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 1, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 1, outcome: "success" },
				{ stock: 1, held: { 2: 1 } },
			],
		],
	},
	{
		name: "the item that disappeared: a part fails by mistake before its partner is printed",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[
				{ set: 1, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[ok("lid"), { stock: 0, held: {} }],
			[
				{ set: 1, outcome: "success" },
				{ stock: 1, held: { 2: 1 } },
			],
		],
	},
	{
		name: "restoring a run does not add an item that does not exist",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 2, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[ok("lid"), { stock: 1, held: { 3: 1 } }],
			[
				{ set: 2, outcome: "success" },
				{ stock: 1, held: { 2: 1 } },
			],
			[ok("body"), { stock: 2, held: { 2: 1, 4: 1 } }],
		],
	},
	{
		name: "a part moved to a test takes the item away, and a later failure changes nothing more",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 1, purpose: "test" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 2, outcome: "failed" },
				{ stock: 0, held: {} },
			],
		],
	},
	{
		name: "the part that held the item moves to a test, then the other part fails",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 2, purpose: "test" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 1, outcome: "failed" },
				{ stock: 0, held: {} },
			],
		],
	},
	{
		name: "a part moved to a test and back brings the item back",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 1, purpose: "test" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 1, purpose: "stock" },
				{ stock: 1, held: { 2: 1 } },
			],
		],
	},
	{
		name: "a part moved to a test after the item was sold is refused",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[{ sell: 1 }, { stock: 0, held: { 2: 1 } }],
			[
				{ set: 1, purpose: "test" },
				{ stock: 0, held: { 2: 1 }, refused: "StockAlreadyGone" },
			],
		],
	},
	{
		name: "a newer run takes the part that another run lost",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 1, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[ok("body"), { stock: 1, held: { 3: 1 } }],
			[
				{ set: 3, outcome: "cancelled" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 1, outcome: "success" },
				{ stock: 1, held: { 2: 1 } },
			],
		],
	},
	{
		name: "a failed run recorded earlier is restored after the set was completed by later runs",
		steps: [
			[bad("body"), { stock: 0, held: {} }],
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 3: 1 } }],
			[
				{ set: 1, outcome: "success" },
				{ stock: 1, held: { 3: 1 } },
			],
		],
	},
	{
		name: "both parts fail and come back in the other order",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 1, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 2, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 2, outcome: "success" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 1, outcome: "success" },
				{ stock: 1, held: { 2: 1 } },
			],
		],
	},
	{
		name: "failed and cancelled are exchanged without moving an item",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[
				{ set: 2, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 2, outcome: "cancelled" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 2, outcome: "failed" },
				{ stock: 0, held: {} },
			],
		],
	},
	{
		name: "a part printed for a test never completes an item for stock",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[
				{ run: "lid", outcome: "success", purpose: "test" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 1, outcome: "failed" },
				{ stock: 0, held: {} },
			],
			[
				{ set: 1, outcome: "success" },
				{ stock: 0, held: {} },
			],
		],
	},
	{
		name: "an item that was sold cannot be taken back, and nothing is written",
		steps: [
			[ok("body"), { stock: 0, held: {} }],
			[ok("lid"), { stock: 1, held: { 2: 1 } }],
			[{ sell: 1 }, { stock: 0, held: { 2: 1 } }],
			[
				{ set: 1, outcome: "failed" },
				{ stock: 0, held: { 2: 1 }, refused: "StockAlreadyGone" },
			],
			[
				{ set: 2, outcome: "failed" },
				{ stock: 0, held: { 2: 1 }, refused: "StockAlreadyGone" },
			],
		],
	},
]

const hookSetUp = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "hooks", name: "Hooks" })
	yield* addFilament({
		key: "petg-white",
		productLine: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
	})

	const spool = yield* buySpool({
		filamentKey: "petg-white",
		shop: "Amazon",
		purchasedOn: "2026-11-20",
		priceYen: 2000,
		netGrams: 1000,
	})

	yield* addProduct({ designSlug: "hooks", sku: "HOOK", name: "Hook", stockTarget: 2 })

	for (const name of ["body", "lid"]) {
		yield* addPlate({
			designSlug: "hooks",
			name,
			outputs: [{ productSku: "HOOK", quantity: 1 }],
			filaments: [{ filamentKey: "petg-white", grams: 10 }],
		})
	}

	return spool
})

const hooksInStock = Effect.gen(function* () {
	const stock = yield* StockRepository
	const rows = yield* stock.findStock({})

	return rows.reduce((sum, row) => sum + row.quantity, 0)
})

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"changing the result of a run of a set, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			for (const chain of chains) {
				it.effect(chain.name, () =>
					Effect.gen(function* () {
						const spool = yield* hookSetUp
						const runs: Array<PrintJobId> = []
						let sold = 0

						for (const [step, expected] of chain.steps) {
							if ("run" in step) {
								const job = yield* recordJob({
									startedAt: `2026-12-01T${String(10 + runs.length).padStart(2, "0")}:00:00Z`,
									plate: step.run,
									outcome: step.outcome,
									purpose: step.purpose ?? "stock",
									filaments: [{ spoolId: spool.id, grams: 10 }],
								})

								runs.push(job.id)
							}

							if ("sell" in step) {
								sold += step.sell
								yield* moveStock({ productSku: "HOOK", quantity: -step.sell, reason: "adjust" })
							}

							if ("set" in step) {
								const id = runs[step.set - 1]

								if (id === undefined) return yield* Effect.die("no such run in the chain")

								const seen = yield* getPrintJob({ id })
								const result = yield* correct({
									id,
									seenUpdatedAt: seen.updatedAt.toISOString(),
									...(step.outcome === undefined ? {} : { outcome: step.outcome }),
									...(step.purpose === undefined ? {} : { purpose: step.purpose }),
								}).pipe(Effect.result)

								if (expected.refused === undefined) {
									expect(result._tag).toBe("Success")
								} else {
									expect(result._tag === "Failure" ? result.failure._tag : "Success").toBe(
										expected.refused,
									)
								}
							}

							// Stock is the items of every complete pair, and the items sit on exactly the runs that completed one.
							expect(yield* hooksInStock).toBe(expected.stock)

							const held = yield* Effect.forEach(runs, (id) =>
								getPrintJob({ id }).pipe(
									Effect.map((job) =>
										job.outputs.reduce((sum, output) => sum + output.quantity, 0),
									),
								),
							)

							expect(held.map((quantity, index) => [index + 1, quantity])).toStrictEqual(
								held.map((_, index) => [index + 1, expected.held[index + 1] ?? 0]),
							)
							expect(held.reduce((sum, quantity) => sum + quantity, 0) - sold).toBe(expected.stock)
						}
					}),
				)
			}

			it.effect("writes a history row for every run whose items moved", () =>
				Effect.gen(function* () {
					const spool = yield* hookSetUp
					const record = (plate: Plate, hour: number) =>
						recordJob({
							startedAt: `2026-12-01T${hour}:00:00Z`,
							plate,
							outcome: "success",
							purpose: "stock",
							filaments: [{ spoolId: spool.id, grams: 10 }],
						})
					const body = yield* record("body", 10)
					const lid = yield* record("lid", 11)
					const corrected = yield* correct({
						id: body.id,
						seenUpdatedAt: body.updatedAt.toISOString(),
						outcome: "failed",
					})
					const lidHistory = yield* listPrintJobEdits({ id: lid.id })

					expect(Option.map(corrected.edit, (edit) => edit.notices)).toStrictEqual(
						Option.some([{ _tag: "ItemsMoved", productSkus: ["HOOK"] }]),
					)
					expect(lidHistory).toHaveLength(1)
					expect(lidHistory[0]?.stock).toStrictEqual([{ productSku: "HOOK", quantity: -1 }])
					expect(lidHistory[0]?.changes).toMatchObject([{ field: "items", to: [] }])
				}),
			)
		})
	},
)
