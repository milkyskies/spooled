import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { CreateTasksInput, createTasks } from "../../application/use-case/create-tasks"
import {
	GetDesignBySlugInput,
	getDesignBySlug,
} from "../../application/use-case/get-design-by-slug"
import { listDesigns } from "../../application/use-case/list-designs"
import { ListPlatesInput, listPlates } from "../../application/use-case/list-plates"
import { ListPrintJobsInput, listPrintJobs } from "../../application/use-case/list-print-jobs"
import { listProducts } from "../../application/use-case/list-products"
import { ListTasksInput, listTasks } from "../../application/use-case/list-tasks"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import { UpdateDesignInput, updateDesign } from "../../application/use-case/update-design"
import { UpdateProductInput, updateProduct } from "../../application/use-case/update-product"
import { AgentWrite, AgentWriteId } from "../../domain/models/agent-write"
import { AgentWriteRepository } from "../../domain/repositories/agent-write-repository"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const addProduct = decoded(CreateProductInput, createProduct)
const addPlate = decoded(CreatePlateInput, createPlate)
const addTasks = decoded(CreateTasksInput, createTasks)
const changeDesign = decoded(UpdateDesignInput, updateDesign)
const changeProduct = decoded(UpdateProductInput, updateProduct)
const readDesign = decoded(GetDesignBySlugInput, getDesignBySlug)
const readPlates = decoded(ListPlatesInput, listPlates)
const readJobs = decoded(ListPrintJobsInput, listPrintJobs)
const readTasks = decoded(ListTasksInput, listTasks)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const setUp = Effect.gen(function* () {
	yield* emptyDatabase
	yield* (yield* makeWithDefaults()).execute(sql`truncate agent_write`)
	yield* addDesign({ slug: "shrimp-hotel", name: "Shrimp hotel" })
	yield* addFilament({ key: "petg-white", name: "PETG white", brand: "ELEGOO", material: "PETG" })
	yield* addProduct({ designSlug: "shrimp-hotel", sku: "SHRIMP-HOTEL", name: "Shrimp hotel" })
	yield* addPlate({
		designSlug: "shrimp-hotel",
		name: "body",
		outputs: [{ productSku: "SHRIMP-HOTEL", quantity: 1 }],
		filaments: [{ filamentKey: "petg-white", grams: 10 }],
	})
	yield* addTasks({
		tasks: [{ text: "Measure the shrimp", who: "owner", designSlug: "shrimp-hotel" }],
	})
})

const writeNamed = (tool: string, ref: string, kind: "design" | "product") =>
	Effect.gen(function* () {
		const writes = yield* AgentWriteRepository

		yield* writes.insert(
			AgentWrite.make({
				id: AgentWriteId.make(crypto.randomUUID()),
				actor: "moss",
				tool,
				subjectKind: Option.some(kind),
				subjectRef: Option.some(ref),
				at: new Date("2026-12-01T10:00:00Z"),
			}),
		)
	})

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"renaming a design and a product, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect(
				"keeps plates, tasks, prints and the log with the design, and the old slug still finds it",
				() =>
					Effect.gen(function* () {
						yield* setUp
						yield* writeNamed("UpdateDesign", "shrimp-hotel", "design")

						const renamed = yield* changeDesign({ slug: "shrimp-hotel", newSlug: "shrimp-stones" })

						expect(renamed.slug).toBe("shrimp-stones")
						expect((yield* listDesigns({})).map((design) => design.slug)).toEqual(["shrimp-stones"])
						expect((yield* readDesign({ slug: "shrimp-hotel" })).id).toBe(renamed.id)
						expect(renamed.openTaskCount).toBe(1)

						const job = yield* recordJob({
							startedAt: "2026-12-02T10:00:00Z",
							plate: "body",
							designSlug: "shrimp-hotel",
							outcome: "success",
							purpose: "stock",
							filaments: [],
						})

						expect(job.designSlug).toEqual(Option.some("shrimp-stones"))
						expect(
							(yield* readPlates({ designSlug: "shrimp-hotel" })).map((plate) => plate.name),
						).toEqual(["body"])
						expect(
							(yield* readJobs({ designSlug: "shrimp-hotel" })).map((found) => found.id),
						).toEqual([job.id])
						expect(
							(yield* readTasks({ designSlug: "shrimp-hotel" })).map((task) => task.text),
						).toEqual(["Measure the shrimp"])

						const writes = yield* (yield* AgentWriteRepository).find({
							subject: { kind: "design", ref: "shrimp-stones" },
							limit: 10,
						})

						expect(writes).toHaveLength(1)
					}),
			)

			it.effect("follows a chain of renames, and a design may take its own old slug back", () =>
				Effect.gen(function* () {
					yield* setUp

					const first = yield* changeDesign({ slug: "shrimp-hotel", newSlug: "shrimp-stones" })
					const second = yield* changeDesign({ slug: "shrimp-stones", newSlug: "stones" })

					expect((yield* readDesign({ slug: "shrimp-hotel" })).id).toBe(first.id)
					expect((yield* readDesign({ slug: "shrimp-stones" })).id).toBe(second.id)

					const back = yield* changeDesign({ slug: "stones", newSlug: "shrimp-hotel" })

					expect(back.slug).toBe("shrimp-hotel")
					expect((yield* readDesign({ slug: "stones" })).id).toBe(first.id)
				}),
			)

			it.effect(
				"refuses a slug another design holds, and a slug that is only an old one is free to take",
				() =>
					Effect.gen(function* () {
						yield* setUp
						yield* addDesign({ slug: "hooks", name: "Hooks" })

						const refused = yield* changeDesign({ slug: "hooks", newSlug: "shrimp-hotel" }).pipe(
							Effect.flip,
						)

						expect(refused._tag).toBe("DuplicateDesignSlug")

						yield* changeDesign({ slug: "shrimp-hotel", newSlug: "shrimp-stones" })
						const taken = yield* addDesign({ slug: "shrimp-hotel", name: "A new design" })

						expect((yield* readDesign({ slug: "shrimp-hotel" })).id).toBe(taken.id)
					}),
			)

			it.effect(
				"changes a product's name and SKU and keeps stock, plates and the log with it",
				() =>
					Effect.gen(function* () {
						yield* setUp
						yield* writeNamed("SetStockTarget", "SHRIMP-HOTEL", "product")

						const renamed = yield* changeProduct({
							sku: "SHRIMP-HOTEL",
							name: "Shrimp stones",
							newSku: "SHRIMP-STONES",
						})

						expect(renamed.sku).toBe("SHRIMP-STONES")
						expect(renamed.name).toBe("Shrimp stones")
						expect((yield* listProducts({})).map((product) => product.sku)).toEqual([
							"SHRIMP-STONES",
						])

						const job = yield* recordJob({
							startedAt: "2026-12-02T10:00:00Z",
							outcome: "success",
							purpose: "stock",
							filaments: [],
							outputs: [{ productSku: "SHRIMP-HOTEL", quantity: 2 }],
						})

						expect(job.outputs.map((output) => output.productSku)).toEqual(["SHRIMP-STONES"])

						const writes = yield* (yield* AgentWriteRepository).find({
							subject: { kind: "product", ref: "SHRIMP-STONES" },
							limit: 10,
						})

						expect(writes).toHaveLength(1)
					}),
			)

			it.effect("refuses a SKU another product holds, and leaves an unknown SKU not found", () =>
				Effect.gen(function* () {
					yield* setUp
					yield* addProduct({ designSlug: "shrimp-hotel", sku: "OTHER", name: "Other" })

					const duplicate = yield* changeProduct({ sku: "OTHER", newSku: "SHRIMP-HOTEL" }).pipe(
						Effect.flip,
					)
					const missing = yield* changeProduct({ sku: "NOPE", name: "Nope" }).pipe(Effect.flip)

					expect(duplicate._tag).toBe("DuplicateProductSku")
					expect(missing._tag).toBe("ProductNotFound")
				}),
			)
		})
	},
)
