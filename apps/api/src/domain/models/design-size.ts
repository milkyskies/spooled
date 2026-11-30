import { Schema } from "effect"
import { DesignId } from "./design"
import { Name } from "./values"

export const SizeKey = Schema.String.check(
	Schema.isPattern(/^[A-Za-z][A-Za-z0-9_-]*$/u, {
		expected: "a letter followed by letters, digits, _ or -, such as widthCm",
	}),
	Schema.isMaxLength(100),
).pipe(Schema.brand("SizeKey"))
export type SizeKey = typeof SizeKey.Type

// A size is printed in a listing as it is, so leftover digits of a calculation are refused.
export const SizeValue = Schema.Finite.check(
	Schema.isBetween({ minimum: 0, maximum: 1_000_000 }),
	Schema.makeFilter((value: number) => Number(value.toFixed(3)) === value, {
		expected: "a number with at most three decimals",
	}),
)

export const DesignSizeValue = Schema.Struct({
	key: SizeKey.annotate({ description: "The name a text uses in braces, such as {widthCm}." }),
	value: SizeValue.annotate({
		description: "The number a text shows in place of the name, without the unit.",
	}),
	unit: Name.check(Schema.isMaxLength(20)).annotate({ description: "The unit, such as cm or g." }),
})
export type DesignSizeValue = typeof DesignSizeValue.Type

export const DesignSize = Schema.Struct({
	...DesignSizeValue.fields,
	updatedAt: Schema.Date,
})
export type DesignSize = typeof DesignSize.Type

export const DesignSizeRecord = Schema.Struct({ designId: DesignId, ...DesignSize.fields })
export type DesignSizeRecord = typeof DesignSizeRecord.Type
