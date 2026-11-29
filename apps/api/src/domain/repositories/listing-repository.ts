import { Context, type Effect, type Option } from "effect"
import type {
	Listing,
	ListingId,
	ListingPrice,
	ListingRecord,
	ListingStatus,
} from "../models/listing"
import type { PlatformKey } from "../models/platform"
import type { ProductId } from "../models/product"
import type { DbError } from "./db-error"

export type NewListing = Pick<
	Listing,
	| "id"
	| "productId"
	| "platformId"
	| "priceYen"
	| "url"
	| "status"
	| "startedOn"
	| "endedOn"
	| "shipWithinDays"
>

export type ListingFilter = {
	readonly platform?: PlatformKey
	readonly productId?: ProductId
	readonly status?: ListingStatus
}

// An absent key keeps the stored value.
export type ListingPatch = Partial<
	Pick<Listing, "priceYen" | "url" | "status" | "startedOn" | "endedOn" | "shipWithinDays">
>

export class ListingRepository extends Context.Service<
	ListingRepository,
	{
		// Ordered by product SKU, then platform key.
		readonly findAll: (
			filter: ListingFilter,
		) => Effect.Effect<ReadonlyArray<ListingRecord>, DbError>
		readonly findById: (id: ListingId) => Effect.Effect<Option.Option<ListingRecord>, DbError>
		readonly insert: (listing: NewListing) => Effect.Effect<void, DbError>
		// False means no listing has the id.
		readonly update: (id: ListingId, patch: ListingPatch) => Effect.Effect<boolean, DbError>
		// A second price on the same day replaces the first.
		readonly upsertPrice: (id: ListingId, price: ListingPrice) => Effect.Effect<void, DbError>
	}
>()("ListingRepository") {}
