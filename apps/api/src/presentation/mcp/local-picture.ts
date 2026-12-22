import { Effect } from "effect"
import { PictureFileUnreadable } from "../../domain/models/picture-file-unreadable"
import { PictureTooLarge } from "../../domain/models/picture-too-large"

// Reads a file of the machine spooled runs on. The size is checked first, so a huge file is never read.
export const readLocalPicture = (path: string, maxBytes: number) =>
	Effect.gen(function* () {
		const file = Bun.file(path)
		const unreadable = () => new PictureFileUnreadable({ path })
		const size = yield* Effect.tryPromise({ try: async () => file.size, catch: unreadable })

		if (!(yield* Effect.tryPromise({ try: () => file.exists(), catch: unreadable }))) {
			return yield* unreadable()
		}

		if (size > maxBytes) return yield* new PictureTooLarge({ maxBytes })

		return yield* Effect.tryPromise({ try: () => file.bytes(), catch: unreadable })
	})
