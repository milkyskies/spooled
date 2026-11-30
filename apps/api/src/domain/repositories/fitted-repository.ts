import { Context, type Effect } from "effect"
import type { StoredBedPosition, StoredNozzlePosition } from "../models/fitted"
import type { DbError } from "./db-error"

export class FittedRepository extends Context.Service<
	FittedRepository,
	{
		// Held until the surrounding transaction ends. Take it before reading the positions to decide a write, so a report and a choice cannot both act on the same state.
		readonly lock: () => Effect.Effect<void, DbError>
		// A position appears once something was fitted there or the printer has reported it.
		readonly findNozzles: () => Effect.Effect<ReadonlyArray<StoredNozzlePosition>, DbError>
		readonly findBed: () => Effect.Effect<ReadonlyArray<StoredBedPosition>, DbError>
		// Takes both positions and replaces the whole state of each.
		readonly saveNozzles: (
			positions: ReadonlyArray<StoredNozzlePosition>,
		) => Effect.Effect<void, DbError>
		readonly saveBed: (position: StoredBedPosition) => Effect.Effect<void, DbError>
	}
>()("FittedRepository") {}
