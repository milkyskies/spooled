import { Effect } from "effect"
import type { ListingRecord } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignSizeRepository } from "../../domain/repositories/design-size-repository"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { PlatformRuleRepository } from "../../domain/repositories/platform-rule-repository"
import { describeListing, rulesOf } from "../../domain/services/describe-listing"

export type ListingDetailRepositories =
	| ListingImageRepository
	| PlatformRuleRepository
	| DesignSizeRepository

export const readListingDetails = (
	listings: ReadonlyArray<ListingRecord>,
): Effect.Effect<ReadonlyArray<ListingDetail>, DbError, ListingDetailRepositories> =>
	Effect.gen(function* () {
		const listingImages = yield* ListingImageRepository
		const platformRules = yield* PlatformRuleRepository
		const designSizes = yield* DesignSizeRepository

		if (listings.length === 0) return []

		const images = yield* listingImages.findByListings(listings.map((listing) => listing.id))
		const rules = yield* platformRules.findAll()
		const sizes = yield* designSizes.findByDesigns([
			...new Set(listings.map((listing) => listing.designId)),
		])

		return listings.map((listing) =>
			describeListing(listing, {
				images: images.filter((image) => image.listingId === listing.id),
				rules: rulesOf(listing.platformId, rules),
				sizes: sizes.filter((size) => size.designId === listing.designId),
			}),
		)
	}).pipe(Effect.withSpan("readListingDetails"))
