import { Context, type Effect } from "effect"
import type { AlertSettings } from "../models/alert-settings"
import type { DbError } from "./db-error"

export class AlertSettingsRepository extends Context.Service<
	AlertSettingsRepository,
	{
		// The defaults when none have been saved.
		readonly find: () => Effect.Effect<AlertSettings, DbError>
		readonly save: (settings: AlertSettings) => Effect.Effect<void, DbError>
	}
>()("AlertSettingsRepository") {}
