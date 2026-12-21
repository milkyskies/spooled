import { Effect, Option, Schema, Struct } from "effect"
import type { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import type { Product } from "../../domain/models/product"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { Name, Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { Transactor } from "../../domain/repositories/transactor"

export const UpdateProductChanges = Schema.Struct({
	name: Schema.optionalKey(Name),
	variant: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Name.annotate({
				description:
					"The colour, size or bundle, such as marble grey. Pass null to remove it. Omit to keep it.",
			}),
		),
	),
	newSku: Schema.optionalKey(
		Sku.annotate({
			description:
				"The SKU the product gets. The old SKU keeps finding the product, so an order that still sends it lands. Listings on the shops keep the old SKU until somebody changes them there.",
		}),
	),
})

export const UpdateProductInput = Schema.Struct({
	sku: Sku,
	...UpdateProductChanges.fields,
})
export type UpdateProductInput = typeof UpdateProductInput.Type

export const updateProduct = (
	input: UpdateProductInput,
): Effect.Effect<
	Product,
	DbError | ProductNotFound | DuplicateProductSku,
	ProductRepository | Transactor
> =>
	Effect.gen(function* () {
		const products = yield* ProductRepository
		const transactor = yield* Transactor
		const { newSku, ...changes } = Struct.omit(input, ["sku"])
		const updated = yield* transactor.run(products.update(input.sku, { ...changes, sku: newSku }))

		if (Option.isNone(updated)) {
			return yield* new ProductNotFound({ sku: input.sku })
		}

		return updated.value
	}).pipe(Effect.withSpan("updateProduct", { attributes: { "product.sku": input.sku } }))
