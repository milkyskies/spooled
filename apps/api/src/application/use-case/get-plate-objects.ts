import { Array as Arr, Effect, Option, Result } from "effect"
import type { PrinterReading } from "../../domain/models/live-printer-status"
import {
	type PlateObject,
	PlateObjects,
	PlateObjectsUnavailable,
} from "../../domain/models/plate-objects"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { matchPlate } from "../../domain/services/match-plate"
import { readPlateObjects } from "../../domain/services/plate-objects"
import { PrinterMonitor } from "../../domain/services/printer-monitor"

const unavailable = (reason: string) => new PlateObjectsUnavailable({ reason })

const known = <A>(value: Option.Option<A>, reason: string) =>
	Option.match(value, {
		onNone: () => Effect.fail(unavailable(reason)),
		onSome: Effect.succeed,
	})

// The copy the plate had when the print started, so a plate sliced again during the print cannot offer another file's objects. The plate is found by the printer's plate name, as the kept files for the grams are.
const keptCopyOf = (reading: PrinterReading) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const files = yield* SlicedFileRepository
		const name = yield* known(reading.plate, "the printer did not name the plate")
		const startedAt = yield* known(
			reading.startedAt,
			"spooled does not know when the print started",
		)
		const match = matchPlate(yield* plates.findAll({ name }), { name, designId: Option.none() })

		if (match._tag === "Unmatched") return yield* unavailable(`spooled has no plate named ${name}`)

		if (match._tag === "Ambiguous")
			return yield* unavailable(`several designs have a plate named ${name}`)

		const file = yield* files.findForPlateAt(match.plate.id, startedAt)

		return yield* known(
			file,
			`spooled holds no sliced file of ${name} from before the print started`,
		)
	})

// The printer numbers the plate it prints. Without that number only a file of one plate is certain, and Studio itself falls back to plate 1.
const plateNumberOf = (reading: PrinterReading) => Option.getOrElse(reading.plateNumber, () => 1)

export const readPrintingPlate = Effect.gen(function* () {
	const reading = yield* (yield* PrinterMonitor).latest

	if (reading.state !== "printing" && reading.state !== "paused")
		return yield* unavailable("no print is running")

	const copy = yield* keptCopyOf(reading)
	const plateNumber = plateNumberOf(reading)
	const read = readPlateObjects(copy.bytes, plateNumber)

	if (Result.isFailure(read)) return yield* unavailable(`${copy.filename}: ${read.failure}`)

	return { reading, plateNumber, objects: read.success.objects, picture: read.success.picture }
})

const dataUrl = (png: Uint8Array) => `data:image/png;base64,${Buffer.from(png).toString("base64")}`

const listed = (objects: ReadonlyArray<PlateObject>, skipped: ReadonlyArray<number>) =>
	objects.map((object) => ({ ...object, skipped: skipped.includes(object.id) }))

export const getPlateObjects = readPrintingPlate.pipe(
	Effect.map(
		({ reading, plateNumber, objects, picture }) =>
			new PlateObjects({
				plate: Option.getOrElse(reading.plate, () => ""),
				plateNumber,
				objects: listed(objects, reading.skippedObjects),
				picture: Option.map(picture, dataUrl),
			}),
	),
	Effect.withSpan("getPlateObjects"),
)

export const nonEmptyObjects = (objects: ReadonlyArray<PlateObject>) =>
	Arr.isReadonlyArrayNonEmpty(objects) ? Option.some(objects) : Option.none()
