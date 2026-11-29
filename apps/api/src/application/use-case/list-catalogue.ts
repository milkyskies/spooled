import { Effect, Schema } from "effect"
import { Design } from "../../domain/models/design"
import { Filament } from "../../domain/models/filament"
import { Product } from "../../domain/models/product"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"

export const Catalogue = Schema.Struct({
	designs: Schema.Array(
		Schema.Struct({
			design: Design,
			products: Schema.Array(Product),
		}),
	),
	filaments: Schema.Array(Filament),
})
export type Catalogue = typeof Catalogue.Type

export const ListCatalogueInput = Schema.Struct({})
export type ListCatalogueInput = typeof ListCatalogueInput.Type

export const listCatalogue = (
	_input: ListCatalogueInput,
): Effect.Effect<Catalogue, DbError, DesignRepository | ProductRepository | FilamentRepository> =>
	Effect.gen(function* () {
		const designRepository = yield* DesignRepository
		const productRepository = yield* ProductRepository
		const filamentRepository = yield* FilamentRepository
		const [designs, products, filaments] = yield* Effect.all(
			[designRepository.findAll(), productRepository.findAll({}), filamentRepository.findAll()],
			{ concurrency: "unbounded" },
		)

		return {
			designs: designs.map((design) => ({
				design,
				products: products.filter((product) => product.designId === design.id),
			})),
			filaments,
		}
	}).pipe(Effect.withSpan("listCatalogue"))
