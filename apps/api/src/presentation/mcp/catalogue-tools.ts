import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { Catalogue, listCatalogue } from "../../application/use-case/list-catalogue"
import { listStudioFilaments } from "../../application/use-case/list-studio-filaments"
import { SetStockTargetInput, setStockTarget } from "../../application/use-case/set-stock-target"
import { UpdateFilamentInput, updateFilament } from "../../application/use-case/update-filament"
import { UpdateProductInput, updateProduct } from "../../application/use-case/update-product"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { DuplicateStudioId } from "../../domain/models/duplicate-studio-id"
import { Filament } from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { Product } from "../../domain/models/product"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { StudioFilament } from "../../domain/models/studio-filament"
import { TemperatureOutsideLimits } from "../../domain/models/temperature-outside-limits"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { Transactor } from "../../domain/repositories/transactor"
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
		"Record a new kind of filament. Takes key, productLine, name, brand and material, and optionally colourHex, diameterMm, speckleColourHex, notes, nozzleSettings, bedSettings and limits. nozzleSettings holds one Bambu Studio preset per nozzle diameter, and bedSettings one entry per build plate type, where usable false means the filament must not print on it. A null temperature prints with the slicer preset's own. limits says what is safe for it, as one whole object: nozzleMinC, nozzleMaxC, bedMinC, bedMaxC, maxFlowMm3PerS (null when no source gives one), basis (maker, other or owner) and source, where each number comes from. Never guess a limit. A set temperature outside the limits is refused. Each nozzleSettings entry can carry recipe, the values that differ from its preset: flowRatio, fanMinSpeedPercent, fanMaxSpeedPercent, overhangFanSpeedPercent, noFanFirstLayers, retractionLengthMm and retractionSpeedMmPerS, each refused outside its range. spooled gives the filament its Bambu Studio identifier, studioId, which never changes. This is the type of plastic, not a physical roll. Use RecordSpoolPurchase when a roll is bought. Every colour of one product as the maker sells it shares one productLine, such as elegoo-rapid-petg, and the joint check treats the colours of one line as the same plastic.",
	parameters: CreateFilamentInput,
	success: Filament,
	failure: Schema.Union([DuplicateFilamentKey, DuplicateStudioId, TemperatureOutsideLimits]),
})

const UpdateFilamentTool = Tool.make("UpdateFilament", {
	description:
		"Record a correction to one kind of filament, found by its key. Takes key, and any of productLine, name, brand, material, colourHex, diameterMm, speckleColourHex, notes, nozzleSettings, bedSettings and limits. Only the fields you pass change, and null clears colourHex, speckleColourHex, notes or limits. A list you pass replaces the whole stored list, so read the filament first and send back the entries to keep. limits says what is safe for it, as one whole object: nozzleMinC, nozzleMaxC, bedMinC, bedMaxC, maxFlowMm3PerS (null when no source gives one), basis (maker, other or owner) and source, where each number comes from. Never guess a limit. A set temperature outside the limits is refused, whichever of the two changes. Each nozzleSettings entry can carry recipe, the values that differ from its preset: flowRatio, fanMinSpeedPercent, fanMaxSpeedPercent, overhangFanSpeedPercent, noFanFirstLayers, retractionLengthMm and retractionSpeedMmPerS, each refused outside its range. A rename keeps the studioId. Every roll of the filament shows the new values. Every colour of one product as the maker sells it shares one productLine, such as elegoo-rapid-petg, and the joint check treats the colours of one line as the same plastic.",
	parameters: UpdateFilamentInput,
	success: Filament,
	failure: Schema.Union([FilamentNotFound, TemperatureOutsideLimits]),
})

const UpdateProductTool = Tool.make("UpdateProduct", {
	description:
		"Record a change to an existing product, found by its SKU: its name, and a new SKU with newSku. Only the fields you pass change. Orders, listings, stock and prints stay attached, and the old SKU keeps finding the product. A listing on a shop keeps the old SKU until somebody changes it there.",
	parameters: UpdateProductInput,
	success: Product,
	failure: Schema.Union([ProductNotFound, DuplicateProductSku]),
})

const SetStockTargetTool = Tool.make("SetStockTarget", {
	description:
		"Record how many finished items of one product, found by its SKU, to keep in stock. PlanQueue queues prints until stock reaches it. Pass null to keep none.",
	parameters: SetStockTargetInput,
	success: Product,
	failure: ProductNotFound,
})

const ListStudioFilamentsTool = Tool.make("ListStudioFilaments", {
	description:
		"Read the Bambu Studio filaments spooled defines, one per filament and nozzle size with a preset: the Studio name, the studioId, the base preset, and every value spooled sets under Studio's own setting names. fab's script writes the Studio import file from this list.",
	success: Schema.Array(StudioFilament),
}).annotate(Tool.Readonly, true)

const ListCatalogueTool = Tool.make("ListCatalogue", {
	description:
		"Read the whole catalogue the business has recorded: every design with its products, its number of open tasks and its first open task (the next step), and every kind of filament with its key, productLine, settings, limits and test prints. Every colour of one product as the maker sells it shares one productLine, such as elegoo-rapid-petg, and the joint check treats the colours of one line as the same plastic. Use it to find slugs, SKUs and filament keys. Use ListSpools for the physical rolls.",
	success: Catalogue,
}).annotate(Tool.Readonly, true)

export const CatalogueToolkit = Toolkit.make(
	CreateProductTool,
	UpdateProductTool,
	CreateFilamentTool,
	UpdateFilamentTool,
	SetStockTargetTool,
	ListCatalogueTool,
	ListStudioFilamentsTool,
)

export const CatalogueToolHandlersLive = CatalogueToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			DesignRepository | ProductRepository | FilamentRepository | Transactor | IdGenerator
		>()

		return {
			CreateProduct: (input) =>
				createProduct(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateProduct: (input) =>
				updateProduct(input).pipe(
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
			ListStudioFilaments: () =>
				listStudioFilaments({}).pipe(Effect.provide(services), Effect.orDie),
		}
	}),
)
