import { DateTime, Effect, Option, Schema } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { maxSlicedFileBytes, SlicedFileId, StoredSlicedFile } from "../../domain/models/sliced-file"
import { SlicedFileTooLarge, UnsupportedSlicedFile } from "../../domain/models/sliced-file-errors"
import type { DbError } from "../../domain/repositories/db-error"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { slicedFileFingerprint } from "../../domain/services/sliced-file-fingerprint"

export const StoreSlicedFileInput = Schema.Struct({
	plateId: PlateId,
	filename: Schema.String,
	bytes: Schema.Uint8Array,
})
export type StoreSlicedFileInput = typeof StoreSlicedFileInput.Type

export const storeSlicedFile = (
	input: StoreSlicedFileInput,
): Effect.Effect<
	StoredSlicedFile,
	DbError | PlateNotFound | SlicedFileTooLarge | UnsupportedSlicedFile,
	PlateRepository | SlicedFileRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const files = yield* SlicedFileRepository
		const plates = yield* PlateRepository
		const ids = yield* IdGenerator

		if (input.bytes.length > maxSlicedFileBytes) {
			return yield* new SlicedFileTooLarge({ maxBytes: maxSlicedFileBytes })
		}

		const found = yield* plates.findById(input.plateId)

		if (Option.isNone(found)) {
			return yield* new PlateNotFound({ id: input.plateId })
		}

		const plate = found.value
		const fingerprint = slicedFileFingerprint(input.bytes)

		if (Option.isNone(fingerprint)) {
			return yield* new UnsupportedSlicedFile({
				reason: "it has no plate G-code inside, so it was not sliced.",
			})
		}

		const stored = yield* files.store(
			plate.id,
			{
				id: SlicedFileId.make(yield* ids.nextId()),
				fingerprint: fingerprint.value,
				filename: input.filename,
				bytes: input.bytes,
			},
			DateTime.toDateUtc(yield* DateTime.now),
		)

		return new StoredSlicedFile({ plateId: plate.id, ...stored })
	}).pipe(Effect.withSpan("storeSlicedFile", { attributes: { "plate.id": input.plateId } }))
