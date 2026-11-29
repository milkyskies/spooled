import { DateTime, Effect, Schema, Struct } from "effect"
import {
	ListingId,
	type ListingRecord,
	ListingStatus,
	ListingUrl,
	ShipWithinDays,
} from "../../domain/models/listing"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import { CalendarDate, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { japanDate } from "../../domain/services/japan-date"
import { getListing } from "./get-listing"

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
})

export const UpdateListingInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
	...UpdateListingChanges.fields,
})
export type UpdateListingInput = typeof UpdateListingInput.Type

const storeChanges = (input: UpdateListingInput) =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const found = yield* listings.update(input.id, Struct.omit(input, ["id"]))

		if (!found) {
			return yield* new ListingNotFound({ id: input.id })
		}

		if (input.priceYen === undefined) return

		const today = japanDate(DateTime.toDateUtc(yield* DateTime.now))

		yield* listings.upsertPrice(input.id, { priceYen: input.priceYen, changedOn: today })
	})

export const updateListing = (
	input: UpdateListingInput,
): Effect.Effect<ListingRecord, DbError | ListingNotFound, ListingRepository | Transactor> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(storeChanges(input))

		return yield* getListing(input.id)
	}).pipe(Effect.withSpan("updateListing", { attributes: { "listing.id": input.id } }))
