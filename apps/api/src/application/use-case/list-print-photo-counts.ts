import { Effect } from "effect"
import type { PrintPhotoCount } from "../../domain/models/print-photo"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintPhotoRepository } from "../../domain/repositories/print-photo-repository"

export const listPrintPhotoCounts = (): Effect.Effect<
	ReadonlyArray<PrintPhotoCount>,
	DbError,
	PrintPhotoRepository
> =>
	Effect.gen(function* () {
		const photos = yield* PrintPhotoRepository

		return yield* photos.counts()
	}).pipe(Effect.withSpan("listPrintPhotoCounts"))
