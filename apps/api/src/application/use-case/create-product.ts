import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { type Product, ProductId, ProductStatus, StockTarget } from "../../domain/models/product"
import { Name, Sku, Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { getDesignBySlug } from "./get-design-by-slug"

export const CreateProductInput = Schema.Struct({
	designSlug: Slug,
	sku: Sku,
	name: Name,
	variant: Schema.OptionFromOptionalNullOr(
		Name.annotate({ description: "The colour, size or bundle, such as marble grey." }),
	),
	status: Schema.OptionFromOptionalNullOr(
		ProductStatus.annotate({ description: "Defaults to active." }),
	),
	stockTarget: Schema.OptionFromOptionalNullOr(
		StockTarget.annotate({ description: "How many to keep in stock. Omit to keep none." }),
	),
})
export type CreateProductInput = typeof CreateProductInput.Type

export const createProduct = (
	input: CreateProductInput,
): Effect.Effect<
	Product,
	DbError | DesignNotFound | DuplicateProductSku,
	DesignRepository | ProductRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const design = yield* getDesignBySlug({ slug: input.designSlug })
		const products = yield* ProductRepository
		const ids = yield* IdGenerator
		const id = ProductId.make(yield* ids.nextId())

		const inserted = yield* products.insert({
			id,
			designId: design.id,
			sku: input.sku,
			name: input.name,
			variant: input.variant,
			status: Option.getOrElse(input.status, () => "active" as const),
			stockTarget: input.stockTarget,
		})

		if (Option.isNone(inserted)) {
			return yield* new DuplicateProductSku({ sku: input.sku })
		}

		return inserted.value
	}).pipe(Effect.withSpan("createProduct", { attributes: { "product.sku": input.sku } }))
