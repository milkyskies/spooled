import { Effect, Layer, Option, Result } from "effect"
import type { PrintFile } from "../../domain/models/finished-print"
import type { SlicedFile } from "../../domain/models/sliced-file"
import type { DbError } from "../../domain/repositories/db-error"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { matchPlate, PlateMatch } from "../../domain/services/match-plate"
import { printedPlateName } from "../../domain/services/printed-plate-name"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { readLayerFeed } from "./layer-feed"
import { readPrintedPlate } from "./slice-info"

const unread = (reason: string) => new SliceUnavailable({ kind: "unread", reason })

// The copy kept for the plate that was printed, when the plate is known by its name alone.
const keptArchive = (
	file: PrintFile,
): Effect.Effect<Option.Option<SlicedFile>, DbError, PlateRepository | SlicedFileRepository> =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const kept = yield* SlicedFileRepository
		const name = printedPlateName(file.subtaskName)

		if (Option.isNone(name)) return Option.none()

		const match = matchPlate(yield* plates.findAll({ name: name.value }), {
			name: name.value,
			designId: Option.none(),
		})

		if (match._tag !== "Matched") return Option.none()

		return yield* kept.findLatestForPlate(match.plate.id)
	})

// Reads sliced files from the printer first. When the printer's copy cannot be read, which is usual because Studio sends to the printer's own memory, the copy kept for the plate stands in.
export const withKeptFiles = Layer.effect(
	PrinterFiles,
	Effect.gen(function* () {
		const printer = yield* PrinterFiles
		const services = yield* Effect.context<PlateRepository | SlicedFileRepository>()

		const fromKept = <A>(
			file: PrintFile,
			original: SliceUnavailable,
			read: (archive: Uint8Array) => Result.Result<A, SliceUnavailable>,
		) =>
			keptArchive(file).pipe(
				Effect.provideContext(services),
				Effect.catch(() => Effect.succeed(Option.none<SlicedFile>())),
				Effect.flatMap(
					Option.match({
						onNone: () => Effect.fail(original),
						onSome: ({ bytes, filename }) =>
							Result.match(read(bytes), {
								onFailure: (failure) =>
									Effect.fail(
										failure.kind === "plate-in-doubt"
											? failure
											: unread(
													`${original.reason}; the kept file ${filename} fails too: ${failure.reason}`,
												),
									),
								onSuccess: Effect.succeed,
							}),
					}),
				),
			)

		return PrinterFiles.of({
			slicedFilaments: (file) =>
				printer
					.slicedFilaments(file)
					.pipe(
						Effect.catch((original) =>
							fromKept(file, original, (bytes) =>
								readPrintedPlate("the kept file", bytes, file.plateIndex).pipe(
									Result.map(({ filaments }) => filaments),
								),
							),
						),
					),
			slicedLayers: (file) =>
				printer.slicedLayers(file).pipe(
					Effect.catch((original) =>
						fromKept(file, original, (bytes) =>
							readPrintedPlate("the kept file", bytes, file.plateIndex).pipe(
								Result.flatMap(({ filaments }) =>
									readLayerFeed(
										bytes,
										file.plateIndex,
										filaments.map(({ id }) => id),
									).pipe(Result.mapError(unread)),
								),
							),
						),
					),
				),
		})
	}),
)
