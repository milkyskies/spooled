import { and, asc, eq, getColumns, inArray, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import { Listing, ListingId, ListingPrice, ListingRecord } from "../../domain/models/listing"
import { PlatformKey } from "../../domain/models/platform"
import { Sku } from "../../domain/models/values"
import {
	type ListingFilter,
	type ListingPatch,
	ListingRepository,
	type NewListing,
} from "../../domain/repositories/listing-repository"
import { rowReaders, wrapDbError } from "./query"
import { listingPriceTable, listingTable, platformTable, productTable } from "./schema"

const listings = rowReaders(
	Schema.Struct({ ...Listing.fields, productSku: Sku, platformKey: PlatformKey }),
)
const listingPrices = rowReaders(Schema.Struct({ listingId: ListingId, ...ListingPrice.fields }))

export const ListingRepositoryLive = Layer.effect(
	ListingRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findWhere = (condition: SQL | undefined) =>
			Effect.gen(function* () {
				const found = yield* listings.many(
					db
						.select({
							...getColumns(listingTable),
							productSku: productTable.sku,
							platformKey: platformTable.key,
						})
						.from(listingTable)
						.innerJoin(productTable, eq(listingTable.productId, productTable.id))
						.innerJoin(platformTable, eq(listingTable.platformId, platformTable.id))
						.where(condition)
						.orderBy(asc(productTable.sku), asc(platformTable.key), asc(listingTable.id)),
				)
				const prices = yield* listingPrices.many(
					db
						.select()
						.from(listingPriceTable)
						.where(
							inArray(
								listingPriceTable.listingId,
								found.map((listing) => listing.id),
							),
						)
						.orderBy(asc(listingPriceTable.changedOn)),
				)

				return found.map(
					(listing) =>
						new ListingRecord({
							...listing,
							prices: prices
								.filter((price) => price.listingId === listing.id)
								.map(Struct.omit(["listingId"])),
						}),
				)
			})

		const findAll = (filter: ListingFilter) =>
			findWhere(
				and(
					filter.platform && eq(platformTable.key, filter.platform),
					filter.productId && eq(listingTable.productId, filter.productId),
					filter.status && eq(listingTable.status, filter.status),
				),
			)

		const findById = (id: ListingId) =>
			findWhere(eq(listingTable.id, id)).pipe(Effect.map((found) => Option.fromNullishOr(found[0])))

		const insert = (listing: NewListing) =>
			wrapDbError(
				db
					.insert(listingTable)
					.values({
						...listing,
						url: Option.getOrNull(listing.url),
						startedOn: Option.getOrNull(listing.startedOn),
						endedOn: Option.getOrNull(listing.endedOn),
						shipWithinDays: Option.getOrNull(listing.shipWithinDays),
					})
					.pipe(Effect.asVoid),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: ListingId, patch: ListingPatch) =>
			wrapDbError(
				db
					.update(listingTable)
					.set({
						priceYen: patch.priceYen,
						status: patch.status,
						url: patch.url && Option.getOrNull(patch.url),
						startedOn: patch.startedOn && Option.getOrNull(patch.startedOn),
						endedOn: patch.endedOn && Option.getOrNull(patch.endedOn),
						shipWithinDays: patch.shipWithinDays && Option.getOrNull(patch.shipWithinDays),
						updatedAt: sql`now()`,
					})
					.where(eq(listingTable.id, id))
					.returning({ id: listingTable.id })
					.pipe(Effect.map((updated) => updated.length > 0)),
			)

		const upsertPrice = (id: ListingId, price: ListingPrice) =>
			wrapDbError(
				db
					.insert(listingPriceTable)
					.values({ ...price, listingId: id })
					.onConflictDoUpdate({
						target: [listingPriceTable.listingId, listingPriceTable.changedOn],
						set: { priceYen: price.priceYen, updatedAt: sql`now()` },
					})
					.pipe(Effect.asVoid),
			)

		return ListingRepository.of({ findAll, findById, insert, update, upsertPrice })
	}),
)
