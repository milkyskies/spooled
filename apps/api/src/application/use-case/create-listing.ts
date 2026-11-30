import { DateTime, Effect, Option, Schema } from "effect"
import {
	ListingId,
	type ListingRecord,
	ListingStatus,
	ListingUrl,
	ShipWithinDays,
} from "../../domain/models/listing"
import {
	DispatchNote,
	ListingDescription,
	ListingTags,
	ListingTitle,
} from "../../domain/models/listing-content"
import type { ListingDetail } from "../../domain/models/listing-detail"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import type { ListingNotReady } from "../../domain/models/listing-not-ready"
import { ListingOfAnotherProduct } from "../../domain/models/listing-of-another-product"
import { PlatformKey } from "../../domain/models/platform"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { CalendarDate, Name, Sku, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { japanDate } from "../../domain/services/japan-date"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import { getPlatformByKey } from "./get-platform-by-key"
import { getProductBySku } from "./get-product-by-sku"
import { putListingLive } from "./put-listing-live"
import type { ListingDetailRepositories } from "./read-listing-details"
import { replaceListingImages } from "./replace-listing-images"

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
	title: Schema.OptionFromOptionalNullOr(
		ListingTitle.annotate({
			description: "The title as the shop's form takes it. {key} stands for a size of the design.",
		}),
	),
	description: Schema.OptionFromOptionalNullOr(
		ListingDescription.annotate({
			description:
				"The description as the shop's form takes it. {key} stands for a size of the design.",
		}),
	),
	tags: Schema.optionalKey(ListingTags.annotate({ description: "The tags in order." })),
	category: Schema.OptionFromOptionalNullOr(Name),
	material: Schema.OptionFromOptionalNullOr(Name),
	colour: Schema.OptionFromOptionalNullOr(Name),
	dispatchNote: Schema.OptionFromOptionalNullOr(
		DispatchNote.annotate({ description: "What the shop's form says about dispatch." }),
	),
	copyFromListingId: Schema.OptionFromOptionalNullOr(
		ListingId.annotate({
			description:
				"A listing of the same product whose texts, tags and images this listing starts with. A field given here is used in place of the copied one.",
		}),
	),
})
export type CreateListingInput = typeof CreateListingInput.Type

const findOriginal = (input: CreateListingInput) =>
	Option.match(input.copyFromListingId, {
		onNone: () => Effect.succeedNone,
		onSome: (id) =>
			Effect.gen(function* () {
				const original = yield* getListing(id)

				if (original.productSku !== input.productSku) {
					return yield* new ListingOfAnotherProduct({
						id,
						sku: original.productSku,
						wantedSku: input.productSku,
					})
				}

				return Option.some(original)
			}),
	})

export const createListing = (
	input: CreateListingInput,
): Effect.Effect<
	ListingDetail,
	DbError | ProductNotFound | ListingNotFound | ListingOfAnotherProduct | ListingNotReady,
	| PlatformRepository
	| ProductRepository
	| ListingRepository
	| ListingDetailRepositories
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const platform = yield* getPlatformByKey(input.platform)
		const product = yield* getProductBySku(input.productSku)
		const listings = yield* ListingRepository
		const transactor = yield* Transactor
		const ids = yield* IdGenerator
		const id = ListingId.make(yield* ids.nextId())
		const today = japanDate(DateTime.toDateUtc(yield* DateTime.now))
		const store = Effect.gen(function* () {
			yield* listings.lock()

			const original = yield* findOriginal(input)
			const copied = <A>(
				given: Option.Option<A>,
				read: (listing: ListingRecord) => Option.Option<A>,
			) => Option.orElse(given, () => Option.flatMap(original, read))

			yield* listings.insert({
				id,
				productId: product.id,
				platformId: platform.id,
				priceYen: input.priceYen,
				url: input.url,
				status: input.status,
				startedOn: input.startedOn,
				endedOn: input.endedOn,
				shipWithinDays: input.shipWithinDays,
				title: copied(input.title, (listing) => listing.title),
				description: copied(input.description, (listing) => listing.description),
				tags:
					input.tags ??
					Option.match(original, { onNone: () => [], onSome: (listing) => listing.tags }),
				category: copied(input.category, (listing) => listing.category),
				material: copied(input.material, (listing) => listing.material),
				colour: copied(input.colour, (listing) => listing.colour),
				dispatchNote: copied(input.dispatchNote, (listing) => listing.dispatchNote),
			})
			yield* listings.upsertPrice(id, {
				priceYen: input.priceYen,
				changedOn: Option.getOrElse(input.startedOn, () => today),
			})

			if (Option.isSome(original)) {
				yield* replaceListingImages(id, original.value.id)
			}

			if (input.status === "live") {
				yield* putListingLive(id)
			}
		})

		yield* transactor.run(store)

		return yield* getListingDetail(id)
	}).pipe(Effect.withSpan("createListing", { attributes: { "product.sku": input.productSku } }))
