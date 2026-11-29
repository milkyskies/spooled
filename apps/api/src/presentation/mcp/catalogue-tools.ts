import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { Catalogue, listCatalogue } from "../../application/use-case/list-catalogue"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { Filament } from "../../domain/models/filament"
import { Product } from "../../domain/models/product"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreateProductTool = Tool.make("CreateProduct", {
	description:
		"Record a new sellable product of an existing design: one colour, size or bundle with its own SKU. Name the design by its slug.",
	parameters: CreateProductInput,
	success: Product,
	failure: Schema.Union([DesignNotFound, DuplicateProductSku]),
})

const CreateFilamentTool = Tool.make("CreateFilament", {
	description:
		"Record a new kind of filament: its key, name, brand, material, colour and diameter. This is the type of plastic, not a physical roll. Use RecordSpoolPurchase when a roll is bought.",
	parameters: CreateFilamentInput,
	success: Filament,
	failure: DuplicateFilamentKey,
})

const ListCatalogueTool = Tool.make("ListCatalogue", {
	description:
		"Read the whole catalogue the business has recorded: every design with its products, and every kind of filament with its key. Use it to find slugs, SKUs and filament keys. Use ListSpools for the physical rolls.",
	success: Catalogue,
}).annotate(Tool.Readonly, true)

export const CatalogueToolkit = Toolkit.make(
	CreateProductTool,
	CreateFilamentTool,
	ListCatalogueTool,
)

export const CatalogueToolHandlersLive = CatalogueToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			DesignRepository | ProductRepository | FilamentRepository | IdGenerator
		>()

		return {
			CreateProduct: (input) =>
				createProduct(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			CreateFilament: (input) =>
				createFilament(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListCatalogue: () => listCatalogue({}).pipe(Effect.provide(services), Effect.orDie),
		}
	}),
)
