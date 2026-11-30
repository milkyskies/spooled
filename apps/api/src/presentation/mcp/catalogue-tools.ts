import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { Catalogue, listCatalogue } from "../../application/use-case/list-catalogue"
import { SetStockTargetInput, setStockTarget } from "../../application/use-case/set-stock-target"
import { UpdateFilamentInput, updateFilament } from "../../application/use-case/update-filament"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { Filament } from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { Product } from "../../domain/models/product"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreateProductTool = Tool.make("CreateProduct", {
	description:
		"Record a new sellable product of an existing design: one colour, size or bundle with its own SKU, and how many to keep in stock. Name the design by its slug.",
	parameters: CreateProductInput,
	success: Product,
	failure: Schema.Union([DesignNotFound, DuplicateProductSku]),
})

const CreateFilamentTool = Tool.make("CreateFilament", {
	description:
		"Record a new kind of filament: its key, name, brand, material, colour and diameter, and optionally its slicer preset, speckle colour and notes. This is the type of plastic, not a physical roll. Use RecordSpoolPurchase when a roll is bought.",
	parameters: CreateFilamentInput,
	success: Filament,
	failure: DuplicateFilamentKey,
})

const UpdateFilamentTool = Tool.make("UpdateFilament", {
	description:
		"Record a correction to one kind of filament, found by its key: its name, brand, material, colour, diameter, slicer preset, speckle colour or notes. Only the fields you pass change. Every roll of the filament shows the new values.",
	parameters: UpdateFilamentInput,
	success: Filament,
	failure: FilamentNotFound,
})

const SetStockTargetTool = Tool.make("SetStockTarget", {
	description:
		"Record how many finished items of one product, found by its SKU, to keep in stock. PlanQueue queues prints until stock reaches it. Pass null to keep none.",
	parameters: SetStockTargetInput,
	success: Product,
	failure: ProductNotFound,
})

const ListCatalogueTool = Tool.make("ListCatalogue", {
	description:
		"Read the whole catalogue the business has recorded: every design with its products, and every kind of filament with its key. Use it to find slugs, SKUs and filament keys. Use ListSpools for the physical rolls.",
	success: Catalogue,
}).annotate(Tool.Readonly, true)

export const CatalogueToolkit = Toolkit.make(
	CreateProductTool,
	CreateFilamentTool,
	UpdateFilamentTool,
	SetStockTargetTool,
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
			UpdateFilament: (input) =>
				updateFilament(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			SetStockTarget: (input) =>
				setStockTarget(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListCatalogue: () => listCatalogue({}).pipe(Effect.provide(services), Effect.orDie),
		}
	}),
)
