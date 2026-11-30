import { Schema } from "effect"
import { DesignId } from "./design"
import { ListingContent, ShopText } from "./listing-content"
import { PlatformId, PlatformKey } from "./platform"
import { ProductId } from "./product"
import { CalendarDate, Name, Sku, Slug, Yen } from "./values"

export const ListingId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ListingId"))
export type ListingId = typeof ListingId.Type

export const ListingStatus = Schema.Literals(["draft", "live", "paused", "ended"])
export type ListingStatus = typeof ListingStatus.Type

export const ListingUrl = Schema.String.check(
	Schema.isPattern(/^https?:\/\/\S+$/u, { expected: "a web address starting with http or https" }),
	Schema.isMaxLength(2000),
)

// Ten years is far past any marketplace's limit and keeps the ship date a real calendar date.
export const ShipWithinDays = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 3650 }))

export class Listing extends Schema.Class<Listing>("Listing")({
	id: ListingId,
	productId: ProductId,
	platformId: PlatformId,
	priceYen: Yen,
	url: Schema.OptionFromNullOr(ListingUrl),
	status: ListingStatus,
	startedOn: Schema.OptionFromNullOr(CalendarDate),
	endedOn: Schema.OptionFromNullOr(CalendarDate),
	// How many days after an order the listing promises to ship it.
	shipWithinDays: Schema.OptionFromNullOr(ShipWithinDays),
	...ListingContent.fields,
	// What the shop was last given, with its sizes filled in. Null until the listing first goes live or is marked as updated.
	shopText: Schema.OptionFromNullOr(ShopText),
	shopTextAt: Schema.OptionFromNullOr(Schema.Date),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export const ListingPrice = Schema.Struct({
	priceYen: Yen,
	changedOn: CalendarDate,
})
export type ListingPrice = typeof ListingPrice.Type

export class ListingRecord extends Listing.extend<ListingRecord>("ListingRecord")({
	productSku: Sku,
	productName: Name,
	productVariant: Schema.OptionFromNullOr(Name),
	designId: DesignId,
	designSlug: Slug,
	platformKey: PlatformKey,
	platformName: Name,
	prices: Schema.Array(ListingPrice),
}) {}
