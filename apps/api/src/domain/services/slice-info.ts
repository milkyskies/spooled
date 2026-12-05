import { Option, Result, Schema } from "effect"
import { XMLParser } from "fast-xml-parser"
import { strFromU8, unzipSync } from "fflate"
import { SlicedFilament } from "../models/sliced-filament"
import { SliceUnavailable } from "./printer-files"

const entry = "Metadata/slice_info.config"

const parser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: "",
	isArray: (name) => name === "plate" || name === "metadata" || name === "filament",
})

const SliceInfo = Schema.Struct({
	config: Schema.Struct({
		plate: Schema.Array(
			Schema.Struct({
				metadata: Schema.Array(Schema.Struct({ key: Schema.String, value: Schema.String })),
				filament: Schema.optionalKey(
					Schema.Array(
						Schema.Struct({
							id: Schema.FiniteFromString,
							used_g: Schema.FiniteFromString,
							type: Schema.String,
							color: Schema.String,
						}),
					),
				),
			}),
		),
	}),
})

export type SlicedPlate = {
	readonly index: number
	readonly filaments: ReadonlyArray<SlicedFilament>
	// The slicer's prediction of how long the plate prints.
	readonly seconds: Option.Option<number>
}

const metadataOf = (
	metadata: ReadonlyArray<{ readonly key: string; readonly value: string }>,
	key: string,
) =>
	Option.fromNullishOr(metadata.find((item) => item.key === key)).pipe(
		Option.map((item) => Number(item.value)),
	)

const decodePlates = (document: unknown) =>
	Schema.decodeUnknownOption(SliceInfo)(document).pipe(
		Option.flatMap(({ config }) =>
			Option.all(
				config.plate.map((plate) =>
					Option.all({
						index: metadataOf(plate.metadata, "index"),
						filaments: Schema.decodeUnknownOption(Schema.Array(SlicedFilament))(
							(plate.filament ?? []).map((filament) => ({
								id: filament.id,
								grams: filament.used_g,
								type: filament.type,
								colour: filament.color,
							})),
						),
						seconds: Option.some(
							metadataOf(plate.metadata, "prediction").pipe(
								Option.filter((seconds) => Number.isInteger(seconds) && seconds >= 0),
							),
						),
					}),
				),
			),
		),
	)

// Reads the plates a sliced .3mf file was sliced into. A failure holds the reason.
export const readSlicedPlates = (
	archive: Uint8Array,
): Result.Result<ReadonlyArray<SlicedPlate>, string> =>
	Result.try({
		// Only the one entry is inflated, because the G-code beside it can be very large.
		try: () => unzipSync(archive, { filter: (file) => file.name === entry })[entry],
		catch: () => "the file is not a readable .3mf archive",
	}).pipe(
		Result.flatMap((content) =>
			content === undefined
				? Result.fail(`the .3mf file has no ${entry}`)
				: Result.succeed(strFromU8(content)),
		),
		Result.flatMap((xml) =>
			decodePlates(parser.parse(xml)).pipe(
				Result.fromOption(() => `${entry} is not in the expected format`),
			),
		),
	)

// A file holding another plate than the one printed is not used. Without a plate number only a single-plate file is unambiguous.
export const printedPlate = (
	plates: ReadonlyArray<SlicedPlate>,
	plateIndex: Option.Option<number>,
): Option.Option<SlicedPlate> =>
	Option.match(plateIndex, {
		onNone: () => Option.fromNullishOr(plates.length === 1 ? plates[0] : undefined),
		onSome: (index) => Option.fromNullishOr(plates.find((plate) => plate.index === index)),
	})

const plateInDoubt = (
	path: string,
	plates: ReadonlyArray<SlicedPlate>,
	plateIndex: Option.Option<number>,
) => {
	const reason = Option.match(plateIndex, {
		onNone: () => `${path} holds ${plates.length} plates and the printer gave no plate number`,
		onSome: () => `${path} does not hold the plate that was printed`,
	})

	// A file with no sliced plate says nothing about which one ran.
	return new SliceUnavailable({ kind: plates.length === 0 ? "unread" : "plate-in-doubt", reason })
}

export const readPrintedPlate = (
	path: string,
	archive: Uint8Array,
	plateIndex: Option.Option<number>,
): Result.Result<SlicedPlate, SliceUnavailable> =>
	readSlicedPlates(archive).pipe(
		Result.mapError(
			(reason) => new SliceUnavailable({ kind: "unread", reason: `${reason} (${path})` }),
		),
		Result.flatMap((plates) =>
			printedPlate(plates, plateIndex).pipe(
				Result.fromOption(() => plateInDoubt(path, plates, plateIndex)),
			),
		),
	)
