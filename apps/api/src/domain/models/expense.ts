import { Schema } from "effect"
import { CalendarDate, Name, Yen } from "./values"

export const ExpenseId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ExpenseId"))
export type ExpenseId = typeof ExpenseId.Type

export const ExpenseCategory = Schema.Literals([
	"equipment",
	"tools",
	"parts",
	"supplies",
	"packaging",
	"filament_other",
	"shipping_supplies",
	"fees",
	"other",
]).annotate({
	description:
		"Use parts (部品) for things that go into something sold, such as an ESP32, an LED, screws or an acrylic sheet. Use supplies (消耗品) for things used up while making and bought again, such as sandpaper, tape, glue and paint. Use tools for things that last.",
})
export type ExpenseCategory = typeof ExpenseCategory.Type

export const DepreciationYears = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))

export class Expense extends Schema.Class<Expense>("Expense")({
	id: ExpenseId,
	spentOn: CalendarDate,
	category: ExpenseCategory,
	description: Name,
	vendor: Schema.OptionFromNullOr(Name),
	amountYen: Yen,
	depreciationYears: Schema.OptionFromNullOr(DepreciationYears),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
