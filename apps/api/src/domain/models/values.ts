import { DateTime, Option, Schema, SchemaTransformation } from "effect"

export const Name = Schema.String.check(
	Schema.isTrimmed(),
	Schema.isMinLength(1),
	Schema.isMaxLength(200),
)

export const NonBlankText = Schema.String.check(
	Schema.isPattern(/\S/u, { expected: "text that is not blank" }),
)

const kebabCase = Schema.isPattern(/^[a-z0-9]+(-[a-z0-9]+)*$/u, {
	expected: "lowercase words joined by hyphens, such as shrimp-hotel",
})

export const Slug = Schema.String.check(kebabCase, Schema.isMaxLength(100)).pipe(
	Schema.brand("Slug"),
)
export type Slug = typeof Slug.Type

export const FilamentKey = Schema.String.check(kebabCase, Schema.isMaxLength(100)).pipe(
	Schema.brand("FilamentKey"),
)
export type FilamentKey = typeof FilamentKey.Type

export const ProductLine = Schema.String.check(kebabCase, Schema.isMaxLength(100))
	.pipe(Schema.brand("ProductLine"))
	.annotate({
		description:
			"The product the filament is one colour of, lowercase with hyphens, such as elegoo-rapid-petg. Every colour of one product as the maker sells it shares one line, and the joint check treats the colours of one line as the same plastic.",
	})
export type ProductLine = typeof ProductLine.Type

export const NozzleKey = Schema.String.check(kebabCase, Schema.isMaxLength(100)).pipe(
	Schema.brand("NozzleKey"),
)
export type NozzleKey = typeof NozzleKey.Type

export const BedKey = Schema.String.check(kebabCase, Schema.isMaxLength(100)).pipe(
	Schema.brand("BedKey"),
)
export type BedKey = typeof BedKey.Type

// A key whose position says whether it names a nozzle or a build plate.
export const FittedItemKey = Schema.String.check(kebabCase, Schema.isMaxLength(100))

export const ApiKeyName = Schema.String.check(kebabCase, Schema.isMaxLength(100)).pipe(
	Schema.brand("ApiKeyName"),
)
export type ApiKeyName = typeof ApiKeyName.Type

export const Sku = Schema.String.check(
	Schema.isPattern(/^[A-Z0-9]+(-[A-Z0-9]+)*$/u, {
		expected: "uppercase words joined by hyphens, such as SHRIMP-HOTEL-MARBLE",
	}),
	Schema.isMaxLength(100),
).pipe(Schema.brand("Sku"))
export type Sku = typeof Sku.Type

// The upper bound is the largest value the numeric(10, 2) column holds.
const maxGrams = 99_999_999.99

export const Grams = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: maxGrams })).pipe(
	Schema.brand("Grams"),
)
export type Grams = typeof Grams.Type

// The lower bound is one hundredth of a gram, because anything smaller is stored as zero and breaks the price per gram.
export const PositiveGrams = Schema.Finite.check(
	Schema.isBetween({ minimum: 0.01, maximum: maxGrams }),
).pipe(Schema.brand("Grams"))

// The upper bound is the largest value a Postgres integer column holds.
export const Yen = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2_147_483_647 })).pipe(
	Schema.brand("Yen"),
)
export type Yen = typeof Yen.Type

// Round-tripping rejects dates such as 2026-02-30, which the shape check accepts and Postgres refuses.
const isRealDate = Schema.makeFilter(
	(value: string) =>
		Option.exists(DateTime.make(value), (date) => DateTime.formatIsoDateUtc(date) === value),
	{ expected: "a calendar date written as YYYY-MM-DD", toJsonSchema: () => ({ format: "date" }) },
)

export const CalendarDate = Schema.String.check(
	Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, { expected: "a calendar date written as YYYY-MM-DD" }),
	isRealDate,
).pipe(Schema.brand("CalendarDate"))
export type CalendarDate = typeof CalendarDate.Type

// An offset is required because a time without one would be read in the server's own timezone. The date part is checked separately because JavaScript rolls 30 February over into March.
export const Moment = Schema.String.annotate({
	description: "A moment with its timezone offset, such as 2026-11-29T14:30:00+09:00.",
})
	.check(
		Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/u, {
			expected: "a date and time with a timezone offset, such as 2026-11-29T14:30:00+09:00",
		}),
		Schema.makeFilter((value: string) => Schema.is(CalendarDate)(value.slice(0, 10)), {
			expected: "a moment on a real calendar date",
			toJsonSchema: () => ({ format: "date-time" }),
		}),
	)
	.pipe(Schema.decodeTo(Schema.Date, SchemaTransformation.dateFromString))
