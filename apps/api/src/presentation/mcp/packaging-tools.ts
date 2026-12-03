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
import { Failure } from "../../domain/models/failure"
import { PackagingItem, ProductPackaging } from "../../domain/models/packaging"
import { PackagingItemNotFound } from "../../domain/models/packaging-item-not-found"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const CreatePackagingItemTool = Tool.make("CreatePackagingItem", {
	description:
		"Record a kind of packaging, such as an envelope or a thank-you card, or a bought part that goes into a product, such as an ESP32 (kind part), with what one piece costs in yen. This does not record a purchase: use RecordExpense for the money spent.",
	parameters: CreatePackagingItemInput,
	success: PackagingItem,
	failure: Failure,
})

const ListPackagingItemsTool = Tool.make("ListPackagingItems", {
	description: "Read every kind of packaging with its unit cost in yen.",
	success: Schema.Struct({ packagingItems: Schema.Array(PackagingItem) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const SetProductPackagingTool = Tool.make("SetProductPackaging", {
	description:
		"Set what one item of a product, by SKU, ships with and the bought parts that go into it, each named once from ListPackagingItems. The list replaces what was set before. Returns the packaging and its cost per item, which order margins subtract for every item sold, past orders included.",
	parameters: SetProductPackagingInput,
	success: ProductPackaging,
	failure: Failure,
})

export const PackagingToolkit = Toolkit.make(
	CreatePackagingItemTool,
	ListPackagingItemsTool,
	SetProductPackagingTool,
)

export const PackagingToolHandlersLive = PackagingToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | PackagingRepository | ProductRepository | Transactor | IdGenerator
		>()

		return {
			CreatePackagingItem: (input) => createPackagingItem(input).pipe(answerTool(services)),
			ListPackagingItems: () =>
				listPackagingItems({}).pipe(
					Effect.map((packagingItems) => ({ packagingItems })),
					answerTool(services),
				),
			SetProductPackaging: (input) => setProductPackaging(input).pipe(answerTool(services)),
		}
	}),
)
