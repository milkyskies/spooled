import { Effect } from "effect"
import type { SlicedFileId } from "../../domain/models/sliced-file"
import { SlicedFileNotFound } from "../../domain/models/sliced-file-errors"
import { FileLinks } from "../../domain/services/file-links"
import { getSlicedFile } from "./get-sliced-file"

export type PrintFileLink = {
	readonly id: SlicedFileId
	readonly expires: number
	readonly signature: string
}

// A link that is wrong or too old answers as a missing file, so a guess learns nothing.
export const getPrintFile = ({ id, expires, signature }: PrintFileLink) =>
	Effect.gen(function* () {
		const links = yield* FileLinks
		const valid = yield* links.verify({ slicedFileId: id, expires, signature })

		if (!valid) return yield* new SlicedFileNotFound({ id })

		return yield* getSlicedFile({ id })
	}).pipe(Effect.withSpan("getPrintFile"))
