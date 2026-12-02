import { Effect, Option, Schema } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import type { SlicedFileInfo } from "../../domain/models/sliced-file"
import type { DbError } from "../../domain/repositories/db-error"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"

export const ListPlateSlicedFilesInput = Schema.Struct({
	plateId: PlateId.annotate({ description: "The id of the plate, from ListPlates." }),
})
export type ListPlateSlicedFilesInput = typeof ListPlateSlicedFilesInput.Type

export const listPlateSlicedFiles = (
	input: ListPlateSlicedFilesInput,
): Effect.Effect<
	ReadonlyArray<SlicedFileInfo>,
	DbError | PlateNotFound,
	PlateRepository | SlicedFileRepository
> =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const files = yield* SlicedFileRepository

		if (Option.isNone(yield* plates.findById(input.plateId))) {
			return yield* new PlateNotFound({ id: input.plateId })
		}

		return yield* files.findForPlate(input.plateId)
	}).pipe(Effect.withSpan("listPlateSlicedFiles", { attributes: { "plate.id": input.plateId } }))
