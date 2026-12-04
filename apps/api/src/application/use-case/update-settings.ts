import { Effect, Schema } from "effect"
import { ClockTime } from "../../domain/models/alert-settings"
import {
	ElectricityYenPerKwh,
	PlateGapMinutes,
	PrinterWatts,
	type Settings,
} from "../../domain/models/settings"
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
	hoursStart: Schema.optionalKey(ClockTime).annotate({
		description:
			"When the owner's hours begin, in Japan time, such as 10:30. The queue starts runs only inside the owner's hours, because the owner clears every plate and starts every run by hand.",
	}),
	hoursEnd: Schema.optionalKey(ClockTime).annotate({
		description:
			"When the owner's hours end, in Japan time, such as 23:30. A run may still start at this minute and print through the night. An end equal to the start means any hour.",
	}),
	plateGapMinutes: Schema.optionalKey(PlateGapMinutes).annotate({
		description: "Minutes the owner needs to clear the plate between two runs, such as 15.",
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
