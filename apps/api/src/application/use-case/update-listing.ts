import { DateTime, Effect, Schema, Struct } from "effect"
import { ListingId, ListingStatus, ListingUrl, ShipWithinDays } from "../../domain/models/listing"
import {
	DispatchNote,
	ListingDescription,
	ListingTags,
	ListingTitle,
} from "../../domain/models/listing-content"
import type { ListingDetail } from "../../domain/models/listing-detail"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import type { ListingNotReady } from "../../domain/models/listing-not-ready"
import { CalendarDate, Name, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { japanDate } from "../../domain/services/japan-date"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import { putListingLive } from "./put-listing-live"
import type { ListingDetailRepositories } from "./read-listing-details"

export const UpdateListingChanges = Schema.Struct({
	priceYen: Schema.optionalKey(
		Yen.annotate({
			description: "The new price, which is added to the price history as of today.",
		}),
	),
	status: Schema.optionalKey(ListingStatus),
	url: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ListingUrl.annotate({ description: "Omit to keep the current URL. Pass null to clear it." }),
		),
	),
	startedOn: Schema.optionalKey(Schema.OptionFromNullOr(CalendarDate)),
	endedOn: Schema.optionalKey(Schema.OptionFromNullOr(CalendarDate)),
	shipWithinDays: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ShipWithinDays.annotate({
				description:
					"How many days after an order the listing promises to ship. Omit to keep it. Pass null to clear it.",
			}),
		),
	),
	title: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ListingTitle.annotate({
				description:
					"The title as the shop's form takes it. {key} stands for a size of the design. Pass null to clear it.",
			}),
		),
	),
	description: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ListingDescription.annotate({
				description:
					"The description as the shop's form takes it. {key} stands for a size of the design. Pass null to clear it.",
			}),
		),
	),
	tags: Schema.optionalKey(
		ListingTags.annotate({ description: "Every tag in order. This replaces the stored tags." }),
	),
	category: Schema.optionalKey(Schema.OptionFromNullOr(Name)),
	material: Schema.optionalKey(Schema.OptionFromNullOr(Name)),
	colour: Schema.optionalKey(Schema.OptionFromNullOr(Name)),
	dispatchNote: Schema.optionalKey(
		Schema.OptionFromNullOr(
			DispatchNote.annotate({ description: "What the shop's form says about dispatch." }),
		),
	),
})

export const UpdateListingInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
	...UpdateListingChanges.fields,
})
export type UpdateListingInput = typeof UpdateListingInput.Type

const storeChanges = (input: UpdateListingInput) =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository

		yield* listings.lock()

		const before = yield* getListing(input.id)

		yield* listings.update(input.id, Struct.omit(input, ["id"]))

		if (input.priceYen !== undefined) {
			const today = japanDate(DateTime.toDateUtc(yield* DateTime.now))

			yield* listings.upsertPrice(input.id, { priceYen: input.priceYen, changedOn: today })
		}

		if (input.status === "live" && before.status !== "live") {
			yield* putListingLive(input.id)
		}
	})

export const updateListing = (
	input: UpdateListingInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingNotReady,
	ListingRepository | ListingDetailRepositories | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(storeChanges(input))

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("updateListing", { attributes: { "listing.id": input.id } }))
