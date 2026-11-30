import { Effect } from "effect"
import type { Nozzle } from "../../domain/models/nozzle"
import type { DbError } from "../../domain/repositories/db-error"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"

export const listNozzles = (): Effect.Effect<ReadonlyArray<Nozzle>, DbError, NozzleRepository> =>
	Effect.gen(function* () {
		const nozzles = yield* NozzleRepository

		return yield* nozzles.findAll()
	}).pipe(Effect.withSpan("listNozzles"))
