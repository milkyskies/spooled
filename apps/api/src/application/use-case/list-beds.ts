import { Effect } from "effect"
import type { Bed } from "../../domain/models/bed"
import { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"

export const listBeds = (): Effect.Effect<ReadonlyArray<Bed>, DbError, BedRepository> =>
	Effect.gen(function* () {
		const beds = yield* BedRepository

		return yield* beds.findAll()
	}).pipe(Effect.withSpan("listBeds"))
