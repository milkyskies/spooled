import { Context, type Effect, type Option } from "effect"
import type { BedId } from "../models/bed"
import type { FilamentId } from "../models/filament"
import type { FilamentTest, FilamentTestId } from "../models/filament-test"
import type { NozzleId } from "../models/nozzle"
import type { FilamentKey } from "../models/values"
import type { DbError } from "./db-error"

export type NewFilamentTest = Pick<
	FilamentTest,
	| "id"
	| "position"
	| "testedAt"
	| "passed"
	| "notes"
	| "printJobId"
	| "slicerPreset"
	| "nozzleTemperatureC"
	| "bedTemperatureC"
> & {
	readonly filamentId: FilamentId
	readonly nozzleId: NozzleId
	readonly bedId: BedId
}

// An absent key keeps the stored value.
export type FilamentTestPatch = Partial<
	Pick<FilamentTest, "testedAt" | "passed" | "notes" | "printJobId">
>

// Tests are read with their filament, because its settings say whether a test is current.
export class FilamentTestRepository extends Context.Service<
	FilamentTestRepository,
	{
		// None means no such test.
		readonly findFilamentKey: (
			id: FilamentTestId,
		) => Effect.Effect<Option.Option<FilamentKey>, DbError>
		readonly insert: (test: NewFilamentTest) => Effect.Effect<void, DbError>
		readonly update: (id: FilamentTestId, patch: FilamentTestPatch) => Effect.Effect<void, DbError>
		readonly remove: (id: FilamentTestId) => Effect.Effect<void, DbError>
	}
>()("FilamentTestRepository") {}
