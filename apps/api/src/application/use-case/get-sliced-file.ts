import { Effect, Option, Schema } from "effect"
import { type SlicedFile, SlicedFileId } from "../../domain/models/sliced-file"
import { SlicedFileNotFound } from "../../domain/models/sliced-file-errors"
import type { DbError } from "../../domain/repositories/db-error"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"

export const GetSlicedFileInput = Schema.Struct({ id: SlicedFileId })
export type GetSlicedFileInput = typeof GetSlicedFileInput.Type

export const getSlicedFile = (
	input: GetSlicedFileInput,
): Effect.Effect<SlicedFile, DbError | SlicedFileNotFound, SlicedFileRepository> =>
	Effect.gen(function* () {
		const files = yield* SlicedFileRepository
		const found = yield* files.find(input.id)

		if (Option.isNone(found)) {
			return yield* new SlicedFileNotFound({ id: input.id })
		}

		return found.value
	}).pipe(Effect.withSpan("getSlicedFile"))
