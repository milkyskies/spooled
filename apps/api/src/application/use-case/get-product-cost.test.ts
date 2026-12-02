import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { DesignId } from "../../domain/models/design"
import { PackagingItemId, type PackagingLine } from "../../domain/models/packaging"
import { PlateId } from "../../domain/models/plate-id"
import { PrintJobRecord, type PrintOutcome, type PrintPurpose } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { Product, ProductId } from "../../domain/models/product"
import { SpoolId } from "../../domain/models/spool"
import { FilamentKey, PositiveGrams, Sku, Yen } from "../../domain/models/values"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { getProductCost } from "./get-product-cost"

const hotelId = DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10")
const clipId = DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11")

const product = (suffix: string, designId: DesignId, sku: string) =>
	new Product({
		id: ProductId.make(`01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`),
		designId,
		sku: Sku.make(sku),
		name: sku,
		variant: Option.none(),
		status: "active",
		stockTarget: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const white = product("a1", hotelId, "HOTEL-WHITE")
const marble = product("a2", hotelId, "HOTEL-MARBLE")
const clip = product("b1", clipId, "CLIP-WHITE")
const catalogue = [white, marble, clip]

const outputsOf = (made: ReadonlyArray<readonly [Product, number]>) =>
	made.map(([of, quantity]) => ({ productId: of.id, productSku: of.sku, quantity }))

// The spool costs 1 yen a gram and the job has no minutes, so a job costs as many yen as it used grams.
const job = (fields: {
	readonly yen: number
	readonly designId?: DesignId
	readonly outcome?: PrintOutcome
	readonly purpose?: PrintPurpose
	readonly made?: ReadonlyArray<readonly [Product, number]>
	// What the plate prints on a run that took its outputs from a plate.
	readonly plate?: ReadonlyArray<readonly [Product, number]>
}) =>
	new PrintJobRecord({
		id: PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12"),
		startedAt: new Date(0),
		finishedAt: Option.none(),
		minutes: Option.none(),
		plate: Option.none(),
		designId: Option.fromNullishOr(fields.designId),
		designSlug: Option.none(),
		outcome: fields.outcome ?? "success",
		purpose: fields.purpose ?? "stock",
		failureReason: Option.none(),
		notes: Option.none(),
		source: "manual",
		printerJobId: Option.none(),
		needsReview: false,
		reviewNote: Option.none(),
		gramsEstimate: Option.none(),
		filaments: [
			{
				spoolId: SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b13"),
				filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
				grams: PositiveGrams.make(fields.yen),
				spoolPriceYen: Yen.make(1000),
				spoolNetGrams: PositiveGrams.make(1000),
			},
		],
		outputs: outputsOf(fields.made ?? []),
		plateId: Option.liftPredicate(
			PlateId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b14"),
			() => fields.plate !== undefined,
		),
		plateOutputs: outputsOf(fields.plate ?? []),
		leftNozzleId: Option.none(),
		rightNozzleId: Option.none(),
		bedId: Option.none(),
		leftNozzleKey: Option.none(),
		rightNozzleKey: Option.none(),
		bedKey: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const unused = () => Effect.die("not used")

const costOf = (
	target: Product,
	jobs: ReadonlyArray<PrintJobRecord>,
	bought: ReadonlyArray<PackagingLine> = [],
) =>
	getProductCost({ sku: target.sku }).pipe(
		Effect.provide(
			Layer.mergeAll(
				Layer.succeed(ProductRepository, {
					setStockTarget: unused,
					findAll: (filter) =>
						Effect.succeed(catalogue.filter((item) => item.designId === filter.designId)),
					findBySku: (sku) =>
						Effect.succeed(Option.fromNullishOr(catalogue.find((item) => item.sku === sku))),
					insert: unused,
				}),
				Layer.succeed(PrintJobRepository, {
					findForUpdate: unused,
					update: unused,
					countPlateRuns: unused,
					findAll: () => Effect.succeed(jobs),
					findById: unused,
					findByPrinterJobId: unused,
					insert: unused,
				}),
				Layer.succeed(PackagingRepository, {
					findItems: unused,
					insertItem: unused,
					replaceForProduct: unused,
					findLines: (filter) =>
						Effect.succeed(bought.filter((line) => line.productId === filter.productId)),
				}),
				Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
			),
		),
	)

describe("getProductCost", () => {
	it.effect("splits a job that made two products by quantity", () =>
		Effect.gen(function* () {
			const jobs = [
				job({
					yen: 400,
					made: [
						[white, 3],
						[marble, 1],
					],
				}),
			]

			expect(yield* costOf(white, jobs)).toMatchObject({
				itemsProduced: 3,
				directCostYen: 300,
				unitCostYen: Option.some(100),
			})
			expect(yield* costOf(marble, jobs)).toMatchObject({
				itemsProduced: 1,
				directCostYen: 100,
				unitCostYen: Option.some(100),
			})
		}),
	)

	it.effect("leaves prints that never came into stock out of the unit cost", () =>
		Effect.gen(function* () {
			const jobs = [
				job({ yen: 300, made: [[white, 3]] }),
				job({ yen: 999, made: [[white, 1]], purpose: "personal" }),
				job({ yen: 999, made: [[white, 1]], purpose: "gift" }),
				job({ yen: 999, made: [[white, 1]], purpose: "test" }),
				job({ yen: 999, designId: hotelId, outcome: "failed", purpose: "personal" }),
			]

			expect(yield* costOf(white, jobs)).toMatchObject({
				itemsProduced: 3,
				directCostYen: 300,
				failureShareYen: 0,
				unitCostYen: Option.some(100),
			})
		}),
	)

	it.effect("spreads failed and cancelled stock jobs over every item of their design", () =>
		Effect.gen(function* () {
			const jobs = [
				job({ yen: 300, made: [[white, 3]] }),
				job({ yen: 500, made: [[marble, 5]] }),
				job({ yen: 70, designId: hotelId, outcome: "failed" }),
				job({ yen: 30, designId: hotelId, outcome: "cancelled" }),
				job({ yen: 999, designId: hotelId, outcome: "failed", purpose: "test" }),
				job({ yen: 999, designId: clipId, outcome: "failed" }),
				job({ yen: 999, made: [[clip, 9]] }),
			]

			// The design made 8 items, so 3 of them carry three eighths of the 100 yen lost.
			expect(yield* costOf(white, jobs)).toMatchObject({
				directCostYen: 300,
				failureShareYen: 38,
				unitCostYen: Option.some(113),
			})
		}),
	)

	it.effect("adds exact costs and rounds half up once", () =>
		Effect.gen(function* () {
			const jobs = [0.5, 0.5, 0.5].map((yen) => job({ yen, made: [[white, 1]] }))

			expect(yield* costOf(white, jobs)).toMatchObject({
				directCostYen: 2,
				unitCostYen: Option.some(1),
			})
		}),
	)

	// A product printed on two plates comes out on the second run, and the first run's filament is part of it.
	it.effect("charges a plate run that finished no item to the products on its plate", () =>
		Effect.gen(function* () {
			const jobs = [
				job({ yen: 300, plate: [[white, 1]] }),
				job({ yen: 100, plate: [[white, 1]], made: [[white, 1]] }),
			]

			expect(yield* costOf(white, jobs)).toMatchObject({
				itemsProduced: 1,
				directCostYen: 400,
				unitCostYen: Option.some(400),
			})
		}),
	)

	it.effect("has no unit cost when no items were produced", () =>
		Effect.gen(function* () {
			const jobs = [
				job({ yen: 100, designId: hotelId, outcome: "failed" }),
				job({ yen: 200, made: [[marble, 2]] }),
			]

			expect(yield* costOf(white, jobs)).toMatchObject({
				itemsProduced: 0,
				directCostYen: 0,
				failureShareYen: 0,
				unitCostYen: Option.none(),
			})
		}),
	)

	it.effect("shows what each filament and the failures add to one item", () =>
		Effect.gen(function* () {
			const cost = yield* costOf(white, [
				job({ yen: 300, made: [[white, 3]] }),
				job({ yen: 500, made: [[marble, 5]] }),
				job({ yen: 100, designId: hotelId, outcome: "failed" }),
			])

			// 300 yen of petg over 3 items is 100 each, and the 100 lost carries 3 eighths over 3 items, 12.5 each.
			expect(cost.unitCostYen).toStrictEqual(Option.some(113))
			expect(cost.madeOf).toStrictEqual([
				{
					kind: "filament",
					name: "elegoo-rapid-petg-white",
					grams: Option.some(100),
					quantity: Option.none(),
					costYen: 100,
				},
				{
					kind: "failures",
					name: "failures",
					grams: Option.none(),
					quantity: Option.none(),
					costYen: 13,
				},
			])
		}),
	)

	it.effect("lets the lines of a cost add up to its unit cost when the yen are rounded", () =>
		Effect.gen(function* () {
			const jobs = [
				job({ yen: 100, made: [[white, 3]] }),
				job({ yen: 1, designId: hotelId, outcome: "failed" }),
			]
			const cost = yield* costOf(white, jobs)
			const lines = cost.madeOf.reduce((total, part) => total + part.costYen, 0)

			expect(Option.getOrThrow(cost.unitCostYen)).toBe(lines)
		}),
	)

	it.effect("adds bought parts and packaging on top of the printing", () =>
		Effect.gen(function* () {
			const bought: ReadonlyArray<PackagingLine> = [
				{
					productId: white.id,
					packagingItemId: PackagingItemId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b21"),
					name: "ESP32",
					kind: "part",
					quantity: 1,
					unitCostYen: Yen.make(650),
				},
				{
					productId: white.id,
					packagingItemId: PackagingItemId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b22"),
					name: "Envelope",
					kind: "packaging",
					quantity: 2,
					unitCostYen: Yen.make(40),
				},
			]
			const cost = yield* costOf(white, [job({ yen: 300, made: [[white, 3]] })], bought)

			expect(cost.unitCostYen).toStrictEqual(Option.some(100))
			expect(cost.boughtWith.map((part) => [part.kind, part.name, part.costYen])).toStrictEqual([
				["part", "ESP32", 650],
				["packaging", "Envelope", 80],
			])
			expect(cost.totalYen).toStrictEqual(Option.some(830))
		}),
	)

	it.effect("has no total while no item was produced", () =>
		Effect.gen(function* () {
			const cost = yield* costOf(
				white,
				[],
				[
					{
						productId: white.id,
						packagingItemId: PackagingItemId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b21"),
						name: "ESP32",
						kind: "part",
						quantity: 1,
						unitCostYen: Yen.make(650),
					},
				],
			)

			expect(cost.totalYen).toStrictEqual(Option.none())
			expect(cost.boughtWith).toHaveLength(1)
		}),
	)

	// Way one is one big plate of four. Way two is a body and a lid, which both list the item.
	it.effect("counts the runs of two ways of one product together", () =>
		Effect.gen(function* () {
			const jobs = [
				job({ yen: 400, made: [[white, 4]], plate: [[white, 4]] }),
				job({ yen: 100, plate: [[white, 2]] }),
				job({ yen: 60, made: [[white, 2]], plate: [[white, 2]] }),
			]

			// 560 yen over the 6 items made, which is 93.33 each.
			expect(yield* costOf(white, jobs)).toMatchObject({
				itemsProduced: 6,
				directCostYen: 560,
				unitCostYen: Option.some(93),
			})
		}),
	)

	it.effect("adds the filament of every plate of a set to its items", () =>
		Effect.gen(function* () {
			const jobs = [
				job({ yen: 80, plate: [[white, 2]] }),
				job({ yen: 20, made: [[white, 2]], plate: [[white, 2]] }),
			]
			const cost = yield* costOf(white, jobs)

			expect(cost.unitCostYen).toStrictEqual(Option.some(50))
			expect(cost.madeOf.map((part) => [part.name, part.grams, part.costYen])).toStrictEqual([
				["elegoo-rapid-petg-white", Option.some(50), 50],
			])
		}),
	)
})
