import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	CreatePackagingItemInput,
	createPackagingItem,
} from "../../application/use-case/create-packaging-item"
import { listPackagingItems } from "../../application/use-case/list-packaging-items"
import {
	SetProductPackagingInput,
	setProductPackaging,
} from "../../application/use-case/set-product-packaging"
import { DuplicatePackagingItemName } from "../../domain/models/duplicate-packaging-item-name"
import { PackagingItem, ProductPackaging } from "../../domain/models/packaging"
import { PackagingItemNotFound } from "../../domain/models/packaging-item-not-found"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreatePackagingItemTool = Tool.make("CreatePackagingItem", {
	description:
		"Record a kind of packaging, such as an envelope or a thank-you card, or a bought part that goes into a product, such as an ESP32 (kind part), with what one piece costs in yen. This does not record a purchase: use RecordExpense for the money spent.",
	parameters: CreatePackagingItemInput,
	success: PackagingItem,
	failure: DuplicatePackagingItemName,
})

const ListPackagingItemsTool = Tool.make("ListPackagingItems", {
	description: "Read every kind of packaging with its unit cost in yen.",
	success: Schema.Struct({ packagingItems: Schema.Array(PackagingItem) }),
}).annotate(Tool.Readonly, true)

const SetProductPackagingTool = Tool.make("SetProductPackaging", {
	description:
		"Set what one item of a product, by SKU, ships with and the bought parts that go into it, each named once from ListPackagingItems. The list replaces what was set before. Returns the packaging and its cost per item, which order margins subtract for every item sold, past orders included.",
	parameters: SetProductPackagingInput,
	success: ProductPackaging,
	failure: Schema.Union([ProductNotFound, PackagingItemNotFound]),
})

export const PackagingToolkit = Toolkit.make(
	CreatePackagingItemTool,
	ListPackagingItemsTool,
	SetProductPackagingTool,
)

export const PackagingToolHandlersLive = PackagingToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			PackagingRepository | ProductRepository | Transactor | IdGenerator
		>()

		return {
			CreatePackagingItem: (input) =>
				createPackagingItem(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListPackagingItems: () =>
				listPackagingItems({}).pipe(
					Effect.map((packagingItems) => ({ packagingItems })),
					Effect.provide(services),
					Effect.orDie,
				),
			SetProductPackaging: (input) =>
				setProductPackaging(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
