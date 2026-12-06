import { describe, expect, layer } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { strToU8, zipSync } from "fflate"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { PlateVersionId } from "../../domain/models/plate-version"
import { SlicedFileId } from "../../domain/models/sliced-file"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { withKeptFiles } from "../printer/kept-files"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const addPlate = decoded(CreatePlateInput, createPlate)

const slicedWith = (grams: number) =>
	zipSync({
		"Metadata/slice_info.config": strToU8(
			`<config><plate><metadata key="index" value="1"/><filament id="1" type="PETG" color="#FFFFFF" used_m="1" used_g="${grams}"/></plate></config>`,
		),
		"Metadata/plate_1.gcode": strToU8("; total layer number: 1\nM73 L1\nG1 E1\n"),
	})

const printerCannotRead = new SliceUnavailable({
	kind: "unread",
	reason: "the file is in the printer's own memory",
})

const keptFilesOverPrinter = withKeptFiles.pipe(
	Layer.provide(
		Layer.succeed(PrinterFiles, {
			slicedFilaments: () => Effect.fail(printerCannotRead),
			slicedLayers: () => Effect.fail(printerCannotRead),
		}),
	),
)

const printedFile = {
	url: Option.none(),
	gcodeFile: Option.none(),
	subtaskName: Option.some("body"),
	plateIndex: Option.none(),
	runFirstSeenAt: Option.none(),
}

describe.skipIf(Option.isNone(testDatabaseUrl))("kept sliced files, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("charges the file the plate had when the print started, not one stored later", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* addDesign({ slug: "hooks", name: "Hooks" })
				yield* addFilament({
					key: "petg-white",
					productLine: "petg-white",
					name: "PETG white",
					brand: "ELEGOO",
					material: "PETG",
				})

				const plate = yield* addPlate({
					designSlug: "hooks",
					name: "body",
					outputs: [],
					filaments: [],
				})
				const repository = yield* SlicedFileRepository
				const versionId = PlateVersionId.make("01902d4e-7a1c-7c3f-bf2a-0000000000b1")

				yield* (yield* PlateVersionRepository).insert({
					id: versionId,
					plateId: plate.id,
					number: 1,
					modelHash: Option.none(),
					commit: Option.none(),
					uncommitted: false,
					changed: Option.none(),
				})

				const stored = (id: string, grams: number, at: string) =>
					repository.store(
						{ plateId: plate.id, versionId },
						{
							id: SlicedFileId.make(id),
							fingerprint: id,
							modelHash: Option.none(),
							filename: `${id}.3mf`,
							bytes: slicedWith(grams),
						},
						new Date(at),
					)

				yield* stored("01902d4e-7a1c-7c3f-bf2a-0000000000a1", 10, "2026-01-01T00:00:00Z")
				yield* stored("01902d4e-7a1c-7c3f-bf2a-0000000000a2", 99, "2026-01-03T00:00:00Z")

				const files = yield* PrinterFiles.pipe(Effect.provide(keptFilesOverPrinter))
				const { filaments } = yield* files.slicedFilaments(
					printedFile,
					new Date("2026-01-02T00:00:00Z"),
				)

				expect(filaments.map(({ grams }) => grams)).toEqual([10])
			}),
		)
	})
})
