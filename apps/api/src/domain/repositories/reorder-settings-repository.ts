import { Context, type Effect } from "effect"
import type { ReorderSettings } from "../models/reorder"
import type { DbError } from "./db-error"

export class ReorderSettingsRepository extends Context.Service<
	ReorderSettingsRepository,
	{
		// The defaults when none have been saved.
		readonly find: () => Effect.Effect<ReorderSettings, DbError>
		readonly save: (settings: ReorderSettings) => Effect.Effect<void, DbError>
	}
>()("ReorderSettingsRepository") {}
