import { Context, type Effect } from "effect"
import type { StoredSettings } from "../models/settings"
import type { DbError } from "./db-error"

export class SettingRepository extends Context.Service<
	SettingRepository,
	{
		readonly findStored: () => Effect.Effect<StoredSettings, DbError>
		// Writes the keys that are present and leaves every other key as it was.
		readonly save: (changes: StoredSettings) => Effect.Effect<void, DbError>
	}
>()("SettingRepository") {}
