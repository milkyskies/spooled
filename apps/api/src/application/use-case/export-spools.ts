import { Effect } from "effect"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { spoolsCsv } from "../../domain/services/spool-file"

export const exportSpools: Effect.Effect<string, DbError, FilamentRepository | SpoolRepository> =
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const spools = yield* SpoolRepository
		const [filamentList, spoolList] = yield* Effect.all([filaments.findAll(), spools.findAll({})])
		const names = new Map(filamentList.map((filament) => [filament.key, filament.name]))

		return spoolsCsv(
			spoolList.map((spool) => ({ spool, filamentName: names.get(spool.filamentKey) ?? "" })),
		)
	}).pipe(Effect.withSpan("exportSpools"))
