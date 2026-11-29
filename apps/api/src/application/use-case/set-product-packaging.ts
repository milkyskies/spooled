import { Effect, Schema } from "effect"
import { ProductPackaging } from "../../domain/models/packaging"
import { PackagingItemNotFound } from "../../domain/models/packaging-item-not-found"
import { Quantity } from "../../domain/models/print-job"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { Name, Sku, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { getProductBySku } from "./get-product-by-sku"

const PackagingUse = Schema.Struct({
	packagingItem: Name.annotate({
		description: "The name of the packaging item, from ListPackagingItems.",
	}),
	quantity: Quantity.annotate({ description: "How many pieces one item of the product uses." }),
})
type PackagingUse = typeof PackagingUse.Type

export const SetProductPackagingDetails = Schema.Struct({
	items: Schema.Array(PackagingUse)
		.annotate({
			description:
				"Everything one item of the product ships with, each packaging item once. It replaces what was set before, and an empty list removes it all.",
		})
		.check(
			Schema.makeFilter(
				(uses: ReadonlyArray<PackagingUse>) =>
					new Set(uses.map((use) => use.packagingItem)).size === uses.length,
				{ expected: "each packaging item listed once" },
			),
		),
})

export const SetProductPackagingInput = Schema.Struct({
	sku: Sku,
	...SetProductPackagingDetails.fields,
})
export type SetProductPackagingInput = typeof SetProductPackagingInput.Type

const replacePackaging = (input: SetProductPackagingInput) =>
	Effect.gen(function* () {
		const packaging = yield* PackagingRepository
		const product = yield* getProductBySku(input.sku)
		const known = yield* packaging.findItems()

		const uses = yield* Effect.forEach(input.items, (use) =>
			Effect.gen(function* () {
				const item = known.find((candidate) => candidate.name === use.packagingItem)

				if (item === undefined) {
					return yield* new PackagingItemNotFound({ name: use.packagingItem })
				}

				return { packagingItemId: item.id, quantity: use.quantity }
			}),
		)

		yield* packaging.replaceForProduct(product.id, uses)

		const items = yield* packaging.findLines({ productId: product.id })

		return new ProductPackaging({
			productId: product.id,
			productSku: product.sku,
			items,
			costYen: Yen.make(items.reduce((cost, line) => cost + line.quantity * line.unitCostYen, 0)),
		})
	})

export const setProductPackaging = (
	input: SetProductPackagingInput,
): Effect.Effect<
	ProductPackaging,
	DbError | ProductNotFound | PackagingItemNotFound,
	ProductRepository | PackagingRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(replacePackaging(input))
	}).pipe(Effect.withSpan("setProductPackaging", { attributes: { "product.sku": input.sku } }))
