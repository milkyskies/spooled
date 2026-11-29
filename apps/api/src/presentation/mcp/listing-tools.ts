import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreateListingInput, createListing } from "../../application/use-case/create-listing"
import { ListListingsInput, listListings } from "../../application/use-case/list-listings"
import { UpdateListingInput, updateListing } from "../../application/use-case/update-listing"
import { ListingRecord } from "../../domain/models/listing"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreateListingTool = Tool.make("CreateListing", {
	description:
		"Record that one product, found by its SKU, is listed on one marketplace: the price in yen, the status (draft, live, paused, ended), the URL, the dates and the days it promises to ship within.",
	parameters: CreateListingInput,
	success: ListingRecord,
	failure: ProductNotFound,
})

const UpdateListingTool = Tool.make("UpdateListing", {
	description:
		"Record a change to a listing, found by its id from ListListings: a new price (kept in the price history), status, URL, dates or days to ship within. Only the fields you pass change.",
	parameters: UpdateListingInput,
	success: ListingRecord,
	failure: ListingNotFound,
})

const ListListingsTool = Tool.make("ListListings", {
	description:
		"Read the recorded marketplace listings with their ids, product SKUs, platforms, current prices and price history. Filter by platform, product SKU or status.",
	parameters: ListListingsInput,
	success: Schema.Struct({ listings: Schema.Array(ListingRecord) }),
	failure: ProductNotFound,
}).annotate(Tool.Readonly, true)

export const ListingsToolkit = Toolkit.make(CreateListingTool, UpdateListingTool, ListListingsTool)

export const ListingsToolHandlersLive = ListingsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			PlatformRepository | ProductRepository | ListingRepository | Transactor | IdGenerator
		>()

		return {
			CreateListing: (input) =>
				createListing(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateListing: (input) =>
				updateListing(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListListings: (input) =>
				listListings(input).pipe(
					Effect.map((listings) => ({ listings })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
