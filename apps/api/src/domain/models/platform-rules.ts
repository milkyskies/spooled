import { Schema } from "effect"
import { NonBlankText } from "./values"

export const ShopRuleSource = NonBlankText.check(Schema.isMaxLength(500)).annotate({
	description: "Where the number comes from, such as a help page and the day it was read.",
})

const shopRule = (smallest: number) =>
	Schema.Struct({
		limit: Schema.Int.check(Schema.isBetween({ minimum: smallest, maximum: 100_000 })),
		source: ShopRuleSource,
	})

// A shop without tags allows 0 of them.
export const ShopRule = shopRule(0)
export type ShopRule = typeof ShopRule.Type

const PositiveShopRule = shopRule(1)

export const ShopRuleKey = Schema.Literals([
	"titleMax",
	"titleShownFirst",
	"tagMax",
	"descriptionMax",
	"imageMax",
])
export type ShopRuleKey = typeof ShopRuleKey.Type

// Null means nobody has recorded the rule, so nothing is checked against it.
export const PlatformRules = Schema.Struct({
	titleMax: Schema.OptionFromNullOr(
		PositiveShopRule.annotate({ description: "The most characters a title holds." }),
	),
	titleShownFirst: Schema.OptionFromNullOr(
		PositiveShopRule.annotate({
			description: "How many characters of the title the shop shows before it cuts the rest.",
		}),
	),
	tagMax: Schema.OptionFromNullOr(
		ShopRule.annotate({ description: "The most tags a listing holds." }),
	),
	descriptionMax: Schema.OptionFromNullOr(
		PositiveShopRule.annotate({ description: "The most characters a description holds." }),
	),
	imageMax: Schema.OptionFromNullOr(
		PositiveShopRule.annotate({ description: "The most images a listing holds." }),
	),
})
export type PlatformRules = typeof PlatformRules.Type
