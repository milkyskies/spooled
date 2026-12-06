import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { strToU8, zipSync } from "fflate"
import { PlateId } from "../../domain/models/plate-id"
import { SlicedFile, SlicedFileId } from "../../domain/models/sliced-file"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { getPlatePicture } from "./get-plate-picture"

const plateId = PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000c1")
const colouredView = new Uint8Array([137, 80, 78, 71, 1])
const topView = new Uint8Array([137, 80, 78, 71, 2])

const keptFile = (entries: Record<string, Uint8Array>) => {
	const bytes = zipSync(entries)

	return new SlicedFile({
		id: SlicedFileId.make("01902d4e-7a1c-7c3f-bf2a-0000000000f1"),
		filename: "hook-coupon.gcode.3mf",
		sizeBytes: bytes.length,
		fingerprint: "kept",
		storedAt: new Date(0),
		bytes,
	})
}

const unused = () => Effect.die("not used")

const keeping = (file: Option.Option<SlicedFile>) =>
	Layer.succeed(SlicedFileRepository, {
		store: unused,
		findWithoutModelHash: unused,
		setModelHash: unused,
		storeLoose: unused,
		findForPlate: () => Effect.succeed(Option.toArray(file)),
		findForPlateAt: unused,
		find: () => Effect.succeed(file),
		linkJob: unused,
		findForJob: unused,
	})

describe("getPlatePicture", () => {
	it.effect("answers the coloured view of the plate the newest kept file was sliced for", () =>
		Effect.gen(function* () {
			const picture = yield* getPlatePicture({ plateId })

			expect(picture.plateNumber).toBe(3)
			expect(picture.png).toEqual(colouredView)
		}).pipe(
			Effect.provide(
				keeping(
					Option.some(
						keptFile({
							"Metadata/plate_3.gcode": strToU8("G28"),
							"Metadata/plate_3.png": colouredView,
							"Metadata/top_3.png": topView,
							"Metadata/plate_1.png": topView,
						}),
					),
				),
			),
		),
	)

	it.effect("fails with PlatePictureNotFound when the plate has no kept file", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(getPlatePicture({ plateId }))

			expect(error._tag).toBe("PlatePictureNotFound")
		}).pipe(Effect.provide(keeping(Option.none()))),
	)

	it.effect("fails with PlatePictureNotFound when the kept file holds no picture", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(getPlatePicture({ plateId }))

			expect(error._tag).toBe("PlatePictureNotFound")
		}).pipe(
			Effect.provide(keeping(Option.some(keptFile({ "Metadata/plate_1.gcode": strToU8("G28") })))),
		),
	)
})
