import { Schema } from "effect"
import { NonBlankText } from "./values"

const reportFields = {
	current: Schema.Boolean.annotate({
		description: "True when the plate was sliced from the files and settings as they are now.",
	}),
	changed: Schema.Array(NonBlankText).annotate({
		description:
			'The names of what changed since the slice, such as "anchor.step" or "the plate\'s settings". Empty when current is true.',
	}),
}

// What the slicing side says about the plate's finished slice.
export const SliceReport = Schema.Struct(reportFields).check(
	Schema.makeFilter(
		(slice: { readonly current: boolean; readonly changed: ReadonlyArray<string> }) =>
			slice.current === (slice.changed.length === 0),
		{
			expected:
				"an empty changed list when current is true, and at least one name when it is false",
		},
	),
)
export type SliceReport = typeof SliceReport.Type

export const PlateSlice = Schema.Struct({
	...reportFields,
	checkedAt: Schema.Date.annotate({ description: "When spooled received the report." }),
})
export type PlateSlice = typeof PlateSlice.Type
