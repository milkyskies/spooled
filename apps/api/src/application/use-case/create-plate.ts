import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicatePlateName } from "../../domain/models/duplicate-plate-name"
import type { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import { PrintMinutes, Quantity } from "../../domain/models/print-job"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { Name, Sku, Slug } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { plateSet } from "../../domain/services/plate-set"
import { getDesignBySlug } from "./get-design-by-slug"
import { getProductBySku } from "./get-product-by-sku"

const PlateOutputLine = Schema.Struct({
	productSku: Sku.annotate({ description: "The SKU of a product this plate prints." }),
	quantity: Quantity.annotate({
		description:
			"How many items of the product one run prints. For a product made from several plates, how many items this plate's parts are enough for, the same on every plate of the product.",
	}),
})
type PlateOutputLine = typeof PlateOutputLine.Type

export const CreatePlateInput = Schema.Struct({
	designSlug: Slug,
	name: Name.annotate({
		description:
			"The plate name in fab/projects/<slug>/plates.toml, which is also the name the printer reports.",
	}),
	minutes: Schema.OptionFromOptionalNullOr(
		PrintMinutes.annotate({ description: "The slicer's estimate for one run, in minutes." }),
	),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
	outputs: Schema.Array(PlateOutputLine)
		.annotate({
			description:
				"What one run prints, each SKU once. A product made from several plates is listed on every one of them.",
		})
		.check(
			Schema.makeFilter(
				(lines: ReadonlyArray<PlateOutputLine>) =>
					new Set(lines.map((line) => line.productSku)).size === lines.length,
				{ expected: "each product SKU listed once" },
			),
		),
})
export type CreatePlateInput = typeof CreatePlateInput.Type

const storePlate = (input: CreatePlateInput) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const queue = yield* QueueRepository
		const ids = yield* IdGenerator

		yield* queue.lock()

		const design = yield* getDesignBySlug({ slug: input.designSlug })
		const stored = yield* plates.findAll({})

		const outputs = yield* Effect.forEach(input.outputs, ({ productSku, quantity }) =>
			Effect.gen(function* () {
				const product = yield* getProductBySku(productSku)
				const [sibling] = plateSet(stored, product.id)
				const listed = sibling?.outputs.find((output) => output.productId === product.id)

				if (sibling !== undefined && listed !== undefined && listed.quantity !== quantity) {
					return yield* new PlateSetQuantityMismatch({
						sku: productSku,
						quantity,
						plateName: sibling.name,
						plateQuantity: listed.quantity,
					})
				}

				return { productId: product.id, quantity }
			}),
		)
		const id = PlateId.make(yield* ids.nextId())

		const inserted = yield* plates.insert(
			{ id, designId: design.id, name: input.name, minutes: input.minutes, notes: input.notes },
			outputs,
		)

		if (!inserted) {
			return yield* new DuplicatePlateName({ designSlug: design.slug, name: input.name })
		}

		const plate = yield* plates.findById(id)

		if (Option.isNone(plate)) {
			return yield* new DbError({ cause: "the stored plate could not be read back" })
		}

		return plate.value
	})

export const createPlate = (
	input: CreatePlateInput,
): Effect.Effect<
	PlateRecord,
	DbError | DesignNotFound | ProductNotFound | DuplicatePlateName | PlateSetQuantityMismatch,
	| DesignRepository
	| ProductRepository
	| PlateRepository
	| QueueRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storePlate(input))
	}).pipe(Effect.withSpan("createPlate", { attributes: { "plate.name": input.name } }))
