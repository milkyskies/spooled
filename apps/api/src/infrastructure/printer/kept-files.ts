import { Effect, Layer, Option, Result } from "effect"
import type { PrintFile } from "../../domain/models/finished-print"
import type { SlicedFile } from "../../domain/models/sliced-file"
import type { DbError } from "../../domain/repositories/db-error"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { matchPlate } from "../../domain/services/match-plate"
import { printedPlateName } from "../../domain/services/printed-plate-name"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { readLayerFeed } from "./layer-feed"
import { readPrintedPlate } from "./slice-info"

const unread = (reason: string) => new SliceUnavailable({ kind: "unread", reason })

// The copy the printed plate had when the print started, so that a re-slice uploaded during or after the print changes nothing. The plate is known by its name alone.
const keptArchive = (
	file: PrintFile,
	startedAt: Date,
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

		return yield* kept.findForPlateAt(match.plate.id, startedAt)
	})

// Reads sliced files from the printer first. When the printer's copy cannot be read, which is usual because Studio sends to the printer's own memory, the copy the plate had when the print started stands in.
export const withKeptFiles = Layer.effect(
	PrinterFiles,
	Effect.gen(function* () {
		const printer = yield* PrinterFiles
		const services = yield* Effect.context<PlateRepository | SlicedFileRepository>()

		const fromKept = <A>(
			file: PrintFile,
			startedAt: Date,
			original: SliceUnavailable,
			read: (archive: Uint8Array, filename: string) => Result.Result<A, SliceUnavailable>,
		) =>
			keptArchive(file, startedAt).pipe(
				Effect.provideContext(services),
				Effect.catch(() => Effect.succeed(Option.none<SlicedFile>())),
				Effect.flatMap(
					Option.match({
						onNone: () => Effect.fail(original),
						onSome: ({ bytes, filename }) =>
							Result.match(read(bytes, filename), {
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
			slicedFilaments: (file, startedAt) =>
				printer
					.slicedFilaments(file, startedAt)
					.pipe(
						Effect.catch((original) =>
							fromKept(file, startedAt, original, (bytes, filename) =>
								readPrintedPlate("the kept file", bytes, file.plateIndex).pipe(
									Result.map(({ filaments }) => ({ filaments, keptFile: Option.some(filename) })),
								),
							),
						),
					),
			slicedLayers: (file, startedAt) =>
				printer.slicedLayers(file, startedAt).pipe(
					Effect.catch((original) =>
						fromKept(file, startedAt, original, (bytes) =>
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
