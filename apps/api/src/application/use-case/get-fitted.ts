import { Effect } from "effect"
import type { Fitted } from "../../domain/models/fitted"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { readFitted } from "./read-fitted"

export const getFitted = (): Effect.Effect<
	Fitted,
	DbError,
	FittedRepository | NozzleRepository | BedRepository
> => readFitted.pipe(Effect.withSpan("getFitted"))
