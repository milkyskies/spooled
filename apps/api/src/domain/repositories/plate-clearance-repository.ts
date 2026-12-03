import { Context, type Effect, type Option } from "effect"
import type { PlateClearance, PlateClearanceState, PlateClearer } from "../models/plate-clearance"
import type { DbError } from "./db-error"

export type PlateClearanceChange = {
	readonly state: PlateClearanceState
	readonly clearedBy: Option.Option<PlateClearer>
	readonly at: Date
	// The name of the key that asked, or "printer" for a change a printer report made.
	readonly sender: string
}

export class PlateClearanceRepository extends Context.Service<
	PlateClearanceRepository,
	{
		// The latest change, or the unknown state when none was ever recorded.
		readonly current: () => Effect.Effect<PlateClearance, DbError>
		// Adds a change to the log, and the change becomes the state.
		readonly record: (change: PlateClearanceChange) => Effect.Effect<void, DbError>
	}
>()("PlateClearanceRepository") {}
