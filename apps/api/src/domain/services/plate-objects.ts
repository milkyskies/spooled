import { Option, Result, Schema } from "effect"
import { XMLParser } from "fast-xml-parser"
import { strFromU8, unzipSync } from "fflate"
import type { PlateObject } from "../models/plate-objects"

const sliceInfo = "Metadata/slice_info.config"

// Studio saves a top view of each plate beside its thumbnail. The top view shows where each object stands.
const pictureEntries = (plate: number) => [
	`Metadata/top_${plate}.png`,
	`Metadata/plate_${plate}.png`,
]

const parser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: "",
	isArray: (name) => name === "plate" || name === "metadata" || name === "object",
})

const SliceInfo = Schema.Struct({
	config: Schema.Struct({
		plate: Schema.Array(
			Schema.Struct({
				metadata: Schema.Array(Schema.Struct({ key: Schema.String, value: Schema.String })),
				object: Schema.optionalKey(
					Schema.Array(
						Schema.Struct({
							identify_id: Schema.FiniteFromString.check(Schema.isInt()),
							name: Schema.String,
						}),
					),
				),
			}),
		),
	}),
})

export type SlicedPlateObjects = {
	readonly objects: ReadonlyArray<PlateObject>
	readonly picture: Option.Option<Uint8Array>
}

const metadata = (
	plate: { readonly metadata: ReadonlyArray<{ key: string; value: string }> },
	key: string,
) => plate.metadata.find((item) => item.key === key)?.value

// Reads one plate's objects and its picture from a sliced .3mf. A failure holds the reason in words.
export const readPlateObjects = (
	archive: Uint8Array,
	plateNumber: number,
): Result.Result<SlicedPlateObjects, string> => {
	const wanted = new Set([sliceInfo, ...pictureEntries(plateNumber)])

	return Result.try({
		// Only these entries are inflated, because the G-code beside them can be very large.
		try: () => unzipSync(archive, { filter: (file) => wanted.has(file.name) }),
		catch: () => "the file is not a readable .3mf archive",
	}).pipe(
		Result.flatMap((entries) => {
			const xml = entries[sliceInfo]

			if (xml === undefined) return Result.fail(`the file has no ${sliceInfo}`)

			return Schema.decodeUnknownOption(SliceInfo)(parser.parse(strFromU8(xml))).pipe(
				Result.fromOption(() => `${sliceInfo} is not in the expected format`),
				Result.flatMap(({ config }) =>
					Option.fromNullishOr(
						config.plate.find((plate) => metadata(plate, "index") === String(plateNumber)),
					).pipe(Result.fromOption(() => `the file does not hold plate ${plateNumber}`)),
				),
				Result.flatMap((plate) =>
					metadata(plate, "label_object_enabled") === "false"
						? Result.fail(
								"the plate was sliced without object labels, so the printer cannot skip its objects",
							)
						: Result.succeed(plate),
				),
				Result.map((plate) => ({
					objects: (plate.object ?? []).map((object) => ({
						id: object.identify_id,
						name: object.name,
					})),
					picture: Option.fromNullishOr(
						pictureEntries(plateNumber)
							.map((name) => entries[name])
							.find((bytes) => bytes !== undefined),
					),
				})),
			)
		}),
	)
}
