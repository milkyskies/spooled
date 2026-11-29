import { Effect, Schema } from "effect"
import { ElectricityYenPerKwh, PrinterWatts, type Settings } from "../../domain/models/settings"
import type { DbError } from "../../domain/repositories/db-error"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { getSettings } from "./get-settings"

export const UpdateSettingsInput = Schema.Struct({
	printerWatts: Schema.optionalKey(PrinterWatts).annotate({
		description: "The average power the printer draws while printing, in watts, such as 150.",
	}),
	electricityYenPerKwh: Schema.optionalKey(ElectricityYenPerKwh).annotate({
		description: "The price of one kilowatt hour of electricity in yen, such as 31.",
	}),
})
export type UpdateSettingsInput = typeof UpdateSettingsInput.Type

export const updateSettings = (
	input: UpdateSettingsInput,
): Effect.Effect<Settings, DbError, SettingRepository> =>
	Effect.gen(function* () {
		const settings = yield* SettingRepository
		yield* settings.save(input)

		return yield* getSettings({})
	}).pipe(Effect.withSpan("updateSettings"))
