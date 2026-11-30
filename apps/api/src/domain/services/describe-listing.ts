import { Option, Schema } from "effect"
import type { DesignSize } from "../models/design-size"
import type { ListingRecord } from "../models/listing"
import { ListingContentField, ShopText } from "../models/listing-content"
import { type FindingField, ListingDetail, type ListingFinding } from "../models/listing-detail"
import type { ListingImage } from "../models/listing-image"
import type { PlatformId, PlatformRuleRecord } from "../models/platform"
import type { PlatformRules, ShopRule, ShopRuleKey } from "../models/platform-rules"
import { countCharacters, fillSizes, firstCharacters, unknownSizeKeys } from "./listing-text"

export const rulesOf = (
	platformId: PlatformId,
	records: ReadonlyArray<PlatformRuleRecord>,
): PlatformRules => {
	const rule = (key: ShopRuleKey): Option.Option<ShopRule> =>
		Option.fromNullishOr(
			records.find((record) => record.platformId === platformId && record.rule === key),
		).pipe(Option.map(({ limit, source }) => ({ limit, source })))

	return {
		titleMax: rule("titleMax"),
		titleShownFirst: rule("titleShownFirst"),
		tagMax: rule("tagMax"),
		descriptionMax: rule("descriptionMax"),
		imageMax: rule("imageMax"),
	}
}

const noText: ShopText = {
	title: Option.none(),
	description: Option.none(),
	tags: [],
	category: Option.none(),
	material: Option.none(),
	colour: Option.none(),
	dispatchNote: Option.none(),
}

export const shopTextOf = (listing: ListingRecord, sizes: ReadonlyArray<DesignSize>): ShopText => ({
	title: Option.map(listing.title, (text) => fillSizes(text, sizes)),
	description: Option.map(listing.description, (text) => fillSizes(text, sizes)),
	tags: listing.tags,
	category: listing.category,
	material: listing.material,
	colour: listing.colour,
	dispatchNote: listing.dispatchNote,
})

const isSameText = Schema.toEquivalence(ShopText.fields.title)
const isSameTags = Schema.toEquivalence(ShopText.fields.tags)

const changedFields = (shop: ShopText, now: ShopText): ReadonlyArray<ListingContentField> =>
	ListingContentField.literals.filter((field) =>
		field === "tags" ? !isSameTags(shop.tags, now.tags) : !isSameText(shop[field], now[field]),
	)

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

type Counts = ListingDetail["counts"]

const pastLimit = (
	{ platformName }: Pick<ListingRecord, "platformName">,
	rule: Option.Option<ShopRule>,
	finding: {
		readonly field: FindingField
		readonly rule: ShopRuleKey
		readonly count: number
		readonly wording: string
	},
): ReadonlyArray<ListingFinding> =>
	Option.toArray(Option.filter(rule, ({ limit }) => finding.count > limit)).map(
		({ limit, source }) => ({
			field: finding.field,
			rule: finding.rule,
			count: Option.some(finding.count),
			limit: Option.some(limit),
			message: `${finding.wording}, and ${platformName} allows ${limit} (${source}).`,
			blocksLive: true,
		}),
	)

const cutTitle = (
	{ platformName }: Pick<ListingRecord, "platformName">,
	rule: Option.Option<ShopRule>,
	title: string,
	count: number,
): ReadonlyArray<ListingFinding> =>
	Option.toArray(Option.filter(rule, ({ limit }) => count > limit)).map(({ limit, source }) => ({
		field: "title",
		rule: "titleShownFirst",
		count: Option.some(count),
		limit: Option.some(limit),
		message: `${platformName} first shows only ${plural(limit, "character", "characters")} of the title: 「${firstCharacters(title, limit)}」 (${source}).`,
		blocksLive: false,
	}))

const unknownKeys = (
	field: "title" | "description",
	text: Option.Option<string>,
	sizes: ReadonlyArray<DesignSize>,
): ReadonlyArray<ListingFinding> =>
	Option.match(text, {
		onNone: () => [],
		onSome: (written) =>
			unknownSizeKeys(written, sizes).map((key) => ({
				field,
				rule: "sizeKey",
				count: Option.none(),
				limit: Option.none(),
				message: `The ${field} uses {${key}}, and the design has no size with that key.`,
				blocksLive: true,
			})),
	})

const findings = (
	listing: ListingRecord,
	text: ShopText,
	counts: Counts,
	rules: PlatformRules,
	sizes: ReadonlyArray<DesignSize>,
): ReadonlyArray<ListingFinding> => [
	...unknownKeys("title", listing.title, sizes),
	...pastLimit(listing, rules.titleMax, {
		field: "title",
		rule: "titleMax",
		count: counts.title,
		wording: `The title has ${plural(counts.title, "character", "characters")}`,
	}),
	...cutTitle(
		listing,
		rules.titleShownFirst,
		Option.getOrElse(text.title, () => ""),
		counts.title,
	),
	...unknownKeys("description", listing.description, sizes),
	...pastLimit(listing, rules.descriptionMax, {
		field: "description",
		rule: "descriptionMax",
		count: counts.description,
		wording: `The description has ${plural(counts.description, "character", "characters")}`,
	}),
	...pastLimit(listing, rules.tagMax, {
		field: "tags",
		rule: "tagMax",
		count: counts.tags,
		wording: `The listing has ${plural(counts.tags, "tag", "tags")}`,
	}),
	...pastLimit(listing, rules.imageMax, {
		field: "images",
		rule: "imageMax",
		count: counts.images,
		wording: `The listing has ${plural(counts.images, "image", "images")}`,
	}),
]

export const describeListing = (
	listing: ListingRecord,
	books: {
		readonly images: ReadonlyArray<ListingImage>
		readonly rules: PlatformRules
		readonly sizes: ReadonlyArray<DesignSize>
	},
): ListingDetail => {
	const text = shopTextOf(listing, books.sizes)
	const countOf = Option.match({ onNone: () => 0, onSome: countCharacters })
	const counts = {
		title: countOf(text.title),
		description: countOf(text.description),
		tags: listing.tags.length,
		images: books.images.length,
		imagesMade: books.images.filter((image) => Option.isSome(image.file)).length,
	}
	const outOfDateFields =
		listing.status === "live"
			? changedFields(
					Option.getOrElse(listing.shopText, () => noText),
					text,
				)
			: []

	return new ListingDetail({
		...listing,
		...books,
		filled: { title: text.title, description: text.description },
		counts,
		findings: findings(listing, text, counts, books.rules, books.sizes),
		outOfDate: outOfDateFields.length > 0,
		outOfDateFields,
	})
}
