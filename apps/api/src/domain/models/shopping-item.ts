import { Schema, SchemaTransformation } from "effect"
import { ExpenseId } from "./expense"
import { Name, Slug } from "./values"
import { WorkshopItemId } from "./workshop-item"

export const ShoppingItemId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("ShoppingItemId"),
)
export type ShoppingItemId = typeof ShoppingItemId.Type

export const ShoppingItemState = Schema.Literals(["needed", "bought", "dropped"]).annotate({
	description:
		"needed is still to buy. bought has been bought. dropped will not be bought after all.",
})
export type ShoppingItemState = typeof ShoppingItemState.Type

export const ShoppingCount = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 9999 }))

export const ShoppingLink = Schema.String.check(
	Schema.isPattern(/^https?:\/\/\S+$/u, { expected: "a web address that starts with https://" }),
	Schema.isMaxLength(2000),
)

// Text sent by an assistant is compared trimmed, so the whitespace around it is dropped instead of refused.
const trimmedName = (description: string) =>
	Schema.String.annotate({ description }).pipe(Schema.decodeTo(Name, SchemaTransformation.trim()))

export const ShoppingItemName = trimmedName(
	"What to buy, such as cable ties or M3 heat-set inserts. Capital letters do not make it different.",
)

export const ShoppingWhere = trimmedName(
	"Where to buy it, in your own words, such as 100-yen shop, Amazon or hardware store. Use a where already on the list when it fits, so the items group together.",
)

export const ShoppingReason = trimmedName(
	"Why it is needed, in one line, such as for the shrimp hotel lids.",
)

export class ShoppingItem extends Schema.Class<ShoppingItem>("ShoppingItem")({
	id: ShoppingItemId,
	name: Name,
	count: ShoppingCount,
	reason: Schema.OptionFromNullOr(Schema.String),
	where: Schema.OptionFromNullOr(Name).annotate({
		description:
			"Where to buy it. None for an item a supply put on the list when its notes say nothing.",
	}),
	link: Schema.OptionFromNullOr(Schema.String),
	designSlug: Schema.OptionFromNullOr(Slug),
	designName: Schema.OptionFromNullOr(Schema.String),
	workshopItemId: Schema.OptionFromNullOr(WorkshopItemId).annotate({
		description:
			"The supply on Tools that put it on the list by going low or out. Buying it sets that supply back to have.",
	}),
	addedBy: Schema.String.annotate({
		description: "The name of the API key that added it, such as moss or the owner's app.",
	}),
	state: ShoppingItemState,
	settledAt: Schema.OptionFromNullOr(Schema.Date).annotate({
		description: "When it was bought or dropped. None while it is needed.",
	}),
	expenseId: Schema.OptionFromNullOr(ExpenseId).annotate({
		description: "The expense recorded when it was bought with a price.",
	}),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
