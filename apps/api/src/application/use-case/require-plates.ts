import { Effect } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { PlateRepository } from "../../domain/repositories/plate-repository"

// Fails on the first id that names no plate.
export const requirePlates = (ids: ReadonlyArray<PlateId>) =>
	Effect.gen(function* () {
		const repository = yield* PlateRepository

		if (ids.length === 0) return

		const known = new Set((yield* repository.findAll({})).map((plate) => plate.id))
		const missing = ids.find((id) => !known.has(id))

		if (missing !== undefined) {
			return yield* new PlateNotFound({ id: missing })
		}
	}).pipe(Effect.withSpan("requirePlates"))
