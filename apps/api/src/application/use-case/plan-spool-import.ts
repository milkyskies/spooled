import { Effect, Result } from "effect"
import type { SpoolFileInvalid } from "../../domain/models/spool-file"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { type ImportPlan, planImport, readSpoolFile } from "../../domain/services/spool-file"

export const planSpoolImport = (
	csv: string,
): Effect.Effect<ImportPlan, DbError | SpoolFileInvalid, FilamentRepository | SpoolRepository> =>
	Effect.gen(function* () {
		const read = readSpoolFile(csv)

		if (Result.isFailure(read)) return yield* read.failure

		const filaments = yield* FilamentRepository
		const spools = yield* SpoolRepository
		const [filamentList, existing] = yield* Effect.all([filaments.findAll(), spools.findAll({})])

		return planImport(read.success.cells, read.success.unknownColumns, {
			existing,
			filamentIds: new Map(filamentList.map((filament) => [filament.key, filament.id])),
		})
	})
