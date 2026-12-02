import { Effect, Schema } from "effect"
import { AlertSettings, HumidityLimit, QuietHours } from "../../domain/models/alert-settings"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { Transactor } from "../../domain/repositories/transactor"

export const UpdateAlertSettingsChanges = Schema.Struct({
	printFinished: Schema.optionalKey(Schema.Boolean),
	printFailed: Schema.optionalKey(Schema.Boolean),
	printerProblem: Schema.optionalKey(Schema.Boolean),
	printerLost: Schema.optionalKey(Schema.Boolean),
	printCountdown: Schema.optionalKey(Schema.Boolean),
	upkeepDue: Schema.optionalKey(Schema.Boolean),
	filamentShort: Schema.optionalKey(Schema.Boolean),
	slotMismatch: Schema.optionalKey(Schema.Boolean),
	amsHumidity: Schema.optionalKey(Schema.Boolean),
	humidityLimitPercent: Schema.optionalKey(Schema.OptionFromNullOr(HumidityLimit)),
	quietHours: Schema.optionalKey(Schema.OptionFromNullOr(QuietHours)),
})
export type UpdateAlertSettingsChanges = typeof UpdateAlertSettingsChanges.Type

// Changes the settings that are present and leaves the others as they were.
export const updateAlertSettings = (changes: UpdateAlertSettingsChanges) =>
	Effect.gen(function* () {
		const settings = yield* AlertSettingsRepository
		const transactor = yield* Transactor
		const update = Effect.gen(function* () {
			const next = new AlertSettings({ ...(yield* settings.find()), ...changes })

			yield* settings.save(next)

			return next
		})

		return yield* transactor.run(update)
	})
