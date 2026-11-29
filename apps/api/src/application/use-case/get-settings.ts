import { Effect, Schema } from "effect"
import { defaultSettings, Settings } from "../../domain/models/settings"
import type { DbError } from "../../domain/repositories/db-error"
import { SettingRepository } from "../../domain/repositories/setting-repository"

export const GetSettingsInput = Schema.Struct({})
export type GetSettingsInput = typeof GetSettingsInput.Type

export const getSettings = (
	_input: GetSettingsInput,
): Effect.Effect<Settings, DbError, SettingRepository> =>
	Effect.gen(function* () {
		const settings = yield* SettingRepository
		const stored = yield* settings.findStored()

		return new Settings({ ...defaultSettings, ...stored })
	}).pipe(Effect.withSpan("getSettings"))
