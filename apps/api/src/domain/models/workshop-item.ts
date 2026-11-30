import { Schema, SchemaTransformation } from "effect"
import { ExpenseId } from "./expense"
import { Name } from "./values"

export const WorkshopItemId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("WorkshopItemId"),
)
export type WorkshopItemId = typeof WorkshopItemId.Type

export const WorkshopItemKind = Schema.Literals(["equipment", "tool", "supply"]).annotate({
	description:
		"equipment is a machine, such as the printer or a filament dryer. tool is a hand tool that lasts, such as calipers or pliers. supply (消耗品) is used up and bought again, such as screws, glue, tape or sandpaper.",
})
export type WorkshopItemKind = typeof WorkshopItemKind.Type

export const WorkshopItemLevel = Schema.Literals(["have", "low", "out"]).annotate({
	description:
		"How much of a supply is left. have means enough, low means buy more soon, out means none left. Equipment and tools have no level.",
})
export type WorkshopItemLevel = typeof WorkshopItemLevel.Type

// Names are compared trimmed, so the whitespace around a sent name is dropped instead of refused.
export const WorkshopItemName = Schema.String.annotate({
	description: "A unique name, such as M3×8 screws. Capital letters do not make it different.",
}).pipe(Schema.decodeTo(Name, SchemaTransformation.trim()))

export class WorkshopItem extends Schema.Class<WorkshopItem>("WorkshopItem")({
	id: WorkshopItemId,
	kind: WorkshopItemKind,
	name: Name,
	place: Schema.OptionFromNullOr(Name),
	note: Schema.OptionFromNullOr(Schema.String),
	level: Schema.OptionFromNullOr(WorkshopItemLevel),
	expenseId: Schema.OptionFromNullOr(ExpenseId),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
