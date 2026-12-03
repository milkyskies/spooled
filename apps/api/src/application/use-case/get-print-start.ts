import { Effect } from "effect"
import { PrintStarts } from "../../domain/services/print-starts"

export const getPrintStart = Effect.gen(function* () {
	const starts = yield* PrintStarts

	return yield* starts.latest
})
