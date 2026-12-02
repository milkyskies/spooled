import { Effect, Schema } from "effect"
import { ReorderSettings } from "../../domain/models/reorder"
import { FilamentKey } from "../../domain/models/values"
import { ReorderSettingsRepository } from "../../domain/repositories/reorder-settings-repository"
import { Transactor } from "../../domain/repositories/transactor"

export const UpdateReorderSettingsChanges = Schema.Struct({
	deliveryDays: Schema.optionalKey(ReorderSettings.fields.deliveryDays),
	marginDays: Schema.optionalKey(ReorderSettings.fields.marginDays),
	stopWatching: Schema.optionalKey(Schema.Array(FilamentKey)).annotate({
		description: "Filaments to leave off the forecast.",
	}),
	startWatching: Schema.optionalKey(Schema.Array(FilamentKey)).annotate({
		description: "Filaments to put back on the forecast.",
	}),
})
export type UpdateReorderSettingsChanges = typeof UpdateReorderSettingsChanges.Type

// Changes the settings that are present and leaves the others as they were. A filament named in both lists is watched.
export const updateReorderSettings = (changes: UpdateReorderSettingsChanges) =>
	Effect.gen(function* () {
		const settings = yield* ReorderSettingsRepository
		const transactor = yield* Transactor
		const update = Effect.gen(function* () {
			const current = yield* settings.find()
			const resumed = new Set<string>(changes.startWatching ?? [])
			const next = new ReorderSettings({
				deliveryDays: changes.deliveryDays ?? current.deliveryDays,
				marginDays: changes.marginDays ?? current.marginDays,
				unwatched: Array.from(
					new Set([...current.unwatched, ...(changes.stopWatching ?? [])]),
				).filter((key) => !resumed.has(key)),
			})

			yield* settings.save(next)

			return next
		})

		return yield* transactor.run(update)
	})
