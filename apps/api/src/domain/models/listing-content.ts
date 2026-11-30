import { Schema } from "effect"
import { Name, NonBlankText } from "./values"

export const ListingTitle = Schema.String.check(
	Schema.isPattern(/^[^\r\n]*[^\s][^\r\n]*$/u, { expected: "one line of text that is not blank" }),
	Schema.isMaxLength(500),
)

export const ListingDescription = NonBlankText.check(Schema.isMaxLength(20_000))

export const ListingTag = Name.check(
	Schema.isPattern(/^[^\r\n]*$/u, { expected: "one line of text" }),
)

export const ListingTags = Schema.Array(ListingTag).check(
	Schema.isMaxLength(100),
	Schema.makeFilter((tags: ReadonlyArray<string>) => new Set(tags).size === tags.length, {
		expected: "each tag listed once",
	}),
)

export const DispatchNote = NonBlankText.check(Schema.isMaxLength(1000))

// Everything the owner types into a shop's form. A null or an empty list is not written yet.
export const ListingContent = Schema.Struct({
	title: Schema.OptionFromNullOr(ListingTitle),
	description: Schema.OptionFromNullOr(ListingDescription),
	tags: ListingTags,
	category: Schema.OptionFromNullOr(Name),
	material: Schema.OptionFromNullOr(Name),
	colour: Schema.OptionFromNullOr(Name),
	dispatchNote: Schema.OptionFromNullOr(DispatchNote),
})
export type ListingContent = typeof ListingContent.Type

export const ListingContentField = Schema.Literals([
	"title",
	"description",
	"tags",
	"category",
	"material",
	"colour",
	"dispatchNote",
])
export type ListingContentField = typeof ListingContentField.Type

// Filled in, a text can be longer than the same text with its placeholders.
export const ShopText = Schema.Struct({
	...ListingContent.fields,
	title: Schema.OptionFromNullOr(Schema.String),
	description: Schema.OptionFromNullOr(Schema.String),
})
export type ShopText = typeof ShopText.Type
