import { Effect, Option, Schema } from "effect"
import { SkipNotAllowed } from "../../domain/models/plate-objects"
import type { ObjectIds } from "../../domain/models/printer-command"
import { nonEmptyObjects, readPrintingPlate } from "./get-plate-objects"
import { sendToPrinter } from "./send-printer-command"

export const SkipObjectsInput = Schema.Struct({
	objectIds: Schema.NonEmptyArray(Schema.Int).annotate({
		description:
			"The objects to skip, by the id GetPlateObjects gives them. A skip cannot be undone.",
	}),
})
export type SkipObjectsInput = typeof SkipObjectsInput.Type

// Studio downloads the plate's files from the printer before its dialog lists them, so a skip gets longer than a pause to show in the printer's report.
export const skipWindow = "2 minutes"

const distinct = (ids: ObjectIds): ObjectIds => {
	const [first, ...rest] = ids

	return [first, ...rest.filter((id, index) => id !== first && rest.indexOf(id) === index)]
}

// Skips objects of the running print through Studio. The ids must be objects of the printing plate that still print, and at least one object must be left, because Studio turns a skip of every object into a stop.
export const skipObjects = (input: SkipObjectsInput) =>
	Effect.gen(function* () {
		const { reading, objects } = yield* readPrintingPlate
		const plate = yield* Option.match(nonEmptyObjects(objects), {
			onNone: () => Effect.fail(new SkipNotAllowed({ reason: "The plate lists no objects" })),
			onSome: Effect.succeed,
		})
		const objectIds = distinct(input.objectIds)
		const unknown = objectIds.filter((id) => !plate.some((object) => object.id === id))

		if (unknown.length > 0)
			return yield* new SkipNotAllowed({
				reason: `The printing plate has no object ${unknown.join(", ")}`,
			})

		const left = plate.filter(
			(object) => !reading.skippedObjects.includes(object.id) && !objectIds.includes(object.id),
		)

		if (left.length === 0)
			return yield* new SkipNotAllowed({
				reason: "This stops the print: no object would be left. Use Stop instead",
			})

		return yield* sendToPrinter(
			{ kind: "skip-objects", objectIds },
			{ kind: "skip-objects", objectIds, objects: plate },
			skipWindow,
		)
	}).pipe(Effect.withSpan("skipObjects"))
