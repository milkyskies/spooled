import { Schema } from "effect"
import { ListingId, ListingUrl } from "./listing"
import { Name, Yen } from "./values"

export const CompetitorSnapshotId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("CompetitorSnapshotId"),
)
export type CompetitorSnapshotId = typeof CompetitorSnapshotId.Type

export const SnapshotImageUrls = Schema.Array(ListingUrl)
	.check(Schema.isMaxLength(20))
	.annotate({ description: "Web addresses of the images the competitor's page showed." })

// What one competitor's listing looked like at one moment. Snapshots of the same address make that listing's history. spooled never fetches the page, so every field was typed or pasted by the owner or an assistant.
export class CompetitorSnapshot extends Schema.Class<CompetitorSnapshot>("CompetitorSnapshot")({
	id: CompetitorSnapshotId,
	listingId: ListingId,
	shopName: Name.annotate({ description: "The competitor's shop name on the marketplace." }),
	url: ListingUrl.annotate({
		description: "The web address of the competitor's listing. It ties snapshots into one history.",
	}),
	title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500)),
	priceYen: Yen,
	imageUrls: SnapshotImageUrls,
	takenAt: Schema.Date.annotate({ description: "When the page looked like this." }),
	note: Schema.OptionFromNullOr(Schema.String),
	savedBy: Schema.String.annotate({ description: "The name of the API key that saved it." }),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
