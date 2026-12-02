import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import {
	CreatePackagingItemInput,
	createPackagingItem,
} from "../../application/use-case/create-packaging-item"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { getDesignCosts } from "../../application/use-case/get-design-costs"
import { getProductCost } from "../../application/use-case/get-product-cost"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import {
	SetProductPackagingInput,
	setProductPackaging,
} from "../../application/use-case/set-product-packaging"
import { Sku, Slug } from "../../domain/models/values"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addProduct = decoded(CreateProductInput, createProduct)
const addPlate = decoded(CreatePlateInput, createPlate)
const addItem = decoded(CreatePackagingItemInput, createPackagingItem)
const setPackaging = decoded(SetProductPackagingInput, setProductPackaging)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

// A hook is made from one big plate of four (way 1), or from a body and a lid that each list two (way 2). The spool costs 2 yen a gram.
const setUp = Effect.gen(function* () {
	yield* emptyDatabase

	const db = yield* makeWithDefaults()

	yield* db.execute(sql`truncate packaging_item cascade`)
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
		purchasedOn: "2026-11-01",
		priceYen: 2000,
		netGrams: 1000,
	})

	yield* addProduct({ designSlug: "hooks", sku: "HOOK", name: "Hook" })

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
		outputs: [{ productSku: "HOOK", quantity: 2, way: 2 }],
		filaments: grams,
	})
	yield* addPlate({
		designSlug: "hooks",
		name: "lid",
		outputs: [{ productSku: "HOOK", quantity: 2, way: 2 }],
		filaments: grams,
	})

	return spool
})

const run = (plate: string, spoolId: string, grams: number) =>
	recordJob({
		startedAt: "2026-12-01T10:00:00Z",
		plate,
		outcome: "success",
		purpose: "stock",
		filaments: [{ spoolId, grams }],
	})

const printAll = (spoolId: string) =>
	Effect.gen(function* () {
		yield* run("big", spoolId, 80)
		yield* run("body", spoolId, 20)
		yield* run("lid", spoolId, 20)
	})

const correctPrice = (priceYen: number) =>
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		yield* db.execute(sql`update spool set price_yen = ${priceYen}`)
	})

const hook = { sku: Sku.make("HOOK") }

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"the parts of a product's cost, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("adds up the runs of two ways and of a set, with the grams of each", () =>
				Effect.gen(function* () {
					const spool = yield* setUp

					yield* printAll(spool.id)

					const cost = yield* getProductCost(hook)

					// 160 yen of the big plate, and 40 each for the body and the lid, over 6 hooks made.
					expect(cost.itemsProduced).toBe(6)
					expect(cost.unitCostYen).toStrictEqual(Option.some(40))
					expect(cost.madeOf).toStrictEqual([
						{
							kind: "filament",
							name: "petg-white",
							grams: Option.some(20),
							quantity: Option.none(),
							costYen: 40,
						},
					])
				}),
			)

			it.effect("adds a bought part and packaging, and shows what each adds", () =>
				Effect.gen(function* () {
					const spool = yield* setUp

					yield* printAll(spool.id)
					yield* addItem({ name: "ESP32", unitCostYen: 650, kind: "part" })
					yield* addItem({ name: "Envelope", unitCostYen: 40 })
					yield* setPackaging({
						sku: "HOOK",
						items: [
							{ packagingItem: "ESP32", quantity: 1 },
							{ packagingItem: "Envelope", quantity: 2 },
						],
					})

					const cost = yield* getProductCost(hook)

					expect(cost.boughtWith.map((part) => [part.kind, part.name, part.costYen])).toStrictEqual(
						[
							["part", "ESP32", 650],
							["packaging", "Envelope", 80],
						],
					)
					expect(cost.totalYen).toStrictEqual(Option.some(770))
				}),
			)

			it.effect("reprices every part when the price of the spool is corrected", () =>
				Effect.gen(function* () {
					const spool = yield* setUp

					yield* printAll(spool.id)
					yield* addItem({ name: "ESP32", unitCostYen: 650, kind: "part" })
					yield* setPackaging({ sku: "HOOK", items: [{ packagingItem: "ESP32", quantity: 1 }] })

					const before = yield* getProductCost(hook)

					yield* correctPrice(3000)

					const after = yield* getProductCost(hook)
					const costs = yield* getDesignCosts({ slug: Slug.make("hooks") })

					expect(before.totalYen).toStrictEqual(Option.some(690))
					expect(after.unitCostYen).toStrictEqual(Option.some(60))
					expect(after.totalYen).toStrictEqual(Option.some(710))
					expect(costs.products[0]?.actualUnitCostYen).toStrictEqual(after.unitCostYen)
				}),
			)
		})
	},
)
