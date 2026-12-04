import { Schema } from "effect"

// One object of a sliced plate, as slice_info.config lists it.
export const PlateObject = Schema.Struct({
	id: Schema.Int.annotate({
		description:
			"The object's identify_id in the sliced file. The printer's skip command and its list of skipped objects use the same number.",
	}),
	name: Schema.String.annotate({
		description: "The name Studio gave the object. Copies of one part share a name.",
	}),
})
export type PlateObject = typeof PlateObject.Type

export const ListedObject = Schema.Struct({
	...PlateObject.fields,
	skipped: Schema.Boolean.annotate({
		description: "True once the printer reports the object skipped.",
	}),
})
export type ListedObject = typeof ListedObject.Type

// The objects of the plate printing now, from spooled's stored copy of its sliced file.
export class PlateObjects extends Schema.Class<PlateObjects>("PlateObjects")({
	plate: Schema.String.annotate({ description: "The printing plate's name." }),
	plateNumber: Schema.Int.annotate({
		description: "The plate's number in its sliced file, counted from 1.",
	}),
	objects: Schema.Array(ListedObject).annotate({
		description: "Every object of the plate, in the sliced file's order.",
	}),
	picture: Schema.OptionFromNullOr(Schema.String).annotate({
		description:
			"The sliced file's top view of the plate as a data: URL, or null when the file has none.",
	}),
}) {}

export class PlateObjectsUnavailable extends Schema.TaggedError<PlateObjectsUnavailable>()(
	"PlateObjectsUnavailable",
	{ reason: Schema.String },
) {
	readonly category = "unavailable"
	readonly retry = "after-fix"
	readonly fix =
		"spooled needs its own copy of the printing plate's sliced file. Store the file on the plate, or start the print from spooled"

	override get message() {
		return `The object list is not available for this print: ${this.reason}`
	}
}

export class SkipNotAllowed extends Schema.TaggedError<SkipNotAllowed>()("SkipNotAllowed", {
	reason: Schema.String,
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Read the plate's objects again and choose from the ones still printing"

	override get message() {
		return this.reason
	}
}
