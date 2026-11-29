import { DateTime, Effect, Option, Schema } from "effect"
import {
	ListingId,
	type ListingRecord,
	ListingStatus,
	ListingUrl,
	ShipWithinDays,
} from "../../domain/models/listing"
import { PlatformKey } from "../../domain/models/platform"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { CalendarDate, Sku, Yen } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { japanDate } from "../../domain/services/japan-date"
import { getPlatformByKey } from "./get-platform-by-key"
import { getProductBySku } from "./get-product-by-sku"

export const CreateListingInput = Schema.Struct({
	platform: PlatformKey,
	productSku: Sku,
	priceYen: Yen.annotate({ description: "The listed price of one item in yen." }),
	status: ListingStatus,
	url: Schema.OptionFromOptionalNullOr(ListingUrl),
	startedOn: Schema.OptionFromOptionalNullOr(
		CalendarDate.annotate({
			description:
				"The day the listing went on sale. The first price is dated this day, or today when omitted.",
		}),
	),
	endedOn: Schema.OptionFromOptionalNullOr(CalendarDate),
	shipWithinDays: Schema.OptionFromOptionalNullOr(
		ShipWithinDays.annotate({
			description:
				"How many days after an order the listing promises to ship, which sets the ship date of orders that name none.",
		}),
	),
})
export type CreateListingInput = typeof CreateListingInput.Type

export const createListing = (
	input: CreateListingInput,
): Effect.Effect<
	ListingRecord,
	DbError | ProductNotFound,
	PlatformRepository | ProductRepository | ListingRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const platform = yield* getPlatformByKey(input.platform)
		const product = yield* getProductBySku(input.productSku)
		const listings = yield* ListingRepository
		const transactor = yield* Transactor
		const ids = yield* IdGenerator
		const id = ListingId.make(yield* ids.nextId())
		const today = japanDate(DateTime.toDateUtc(yield* DateTime.now))
		const insert = listings.insert({
			id,
			productId: product.id,
			platformId: platform.id,
			priceYen: input.priceYen,
			url: input.url,
			status: input.status,
			startedOn: input.startedOn,
			endedOn: input.endedOn,
			shipWithinDays: input.shipWithinDays,
		})
		const recordPrice = listings.upsertPrice(id, {
			priceYen: input.priceYen,
			changedOn: Option.getOrElse(input.startedOn, () => today),
		})

		yield* transactor.run(Effect.andThen(insert, recordPrice))

		const stored = yield* listings.findById(id)

		if (Option.isNone(stored)) {
			return yield* new DbError({ cause: "the stored listing could not be read back" })
		}

		return stored.value
	}).pipe(Effect.withSpan("createListing", { attributes: { "product.sku": input.productSku } }))
