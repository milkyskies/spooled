import { Schema } from "effect"
import { DesignSize } from "./design-size"
import { ListingRecord } from "./listing"
import { ListingContentField } from "./listing-content"
import { ListingImage } from "./listing-image"
import { PlatformRules, ShopRuleKey } from "./platform-rules"

export const FindingField = Schema.Literals(["title", "description", "tags", "images"])
export type FindingField = typeof FindingField.Type

export const ListingFinding = Schema.Struct({
	field: FindingField,
	// sizeKey is a placeholder that names no size of the design.
	rule: Schema.Union([ShopRuleKey, Schema.Literal("sizeKey")]),
	count: Schema.OptionFromNullOr(Schema.Int),
	limit: Schema.OptionFromNullOr(Schema.Int),
	message: Schema.String,
	// False for a finding that is only good to know.
	blocksLive: Schema.Boolean,
})
export type ListingFinding = typeof ListingFinding.Type

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export class ListingDetail extends ListingRecord.extend<ListingDetail>("ListingDetail")({
	// The title and description with every known placeholder filled, which is what the shop gets.
	filled: Schema.Struct({
		title: Schema.OptionFromNullOr(Schema.String),
		description: Schema.OptionFromNullOr(Schema.String),
	}),
	images: Schema.Array(ListingImage),
	// Characters are counted in the filled text.
	counts: Schema.Struct({
		title: Count,
		description: Count,
		tags: Count,
		images: Count,
		imagesMade: Count,
	}),
	rules: PlatformRules,
	sizes: Schema.Array(DesignSize),
	findings: Schema.Array(ListingFinding),
	// A live listing whose text is no longer what the shop was given.
	outOfDate: Schema.Boolean,
	outOfDateFields: Schema.Array(ListingContentField),
}) {}
