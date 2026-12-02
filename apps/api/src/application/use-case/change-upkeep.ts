import { Effect, Option, Schema } from "effect"
import type { UpkeepLogEntryId, UpkeepTaskId } from "../../domain/models/upkeep"
import { UpkeepLogEntryNotFound, UpkeepTaskNotFound } from "../../domain/models/upkeep-errors"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { UpkeepRepository } from "../../domain/repositories/upkeep-repository"

export const deleteUpkeepTask = (id: UpkeepTaskId) =>
	Effect.gen(function* () {
		const upkeep = yield* UpkeepRepository

		if (Option.isNone(yield* upkeep.findTask(id))) return yield* new UpkeepTaskNotFound({ id })

		yield* upkeep.removeTask(id)
	}).pipe(Effect.withSpan("deleteUpkeepTask"))

// The task goes back to its earlier last done time, because the hours are counted from the newest entry left.
export const deleteUpkeepLogEntry = (id: UpkeepLogEntryId) =>
	Effect.gen(function* () {
		const upkeep = yield* UpkeepRepository

		if (!(yield* upkeep.removeLog(id))) return yield* new UpkeepLogEntryNotFound({ id })
	}).pipe(Effect.withSpan("deleteUpkeepLogEntry"))

export const SetPrinterBaselineInput = Schema.Struct({
	hours: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000 })).annotate({
		description:
			"Whole hours the printer ran before spooled counted. It is added to the printer's total.",
	}),
})
export type SetPrinterBaselineInput = typeof SetPrinterBaselineInput.Type

export const setPrinterBaseline = (input: SetPrinterBaselineInput) =>
	Effect.gen(function* () {
		const settings = yield* SettingRepository

		yield* settings.save({ printerBaselineMinutes: input.hours * 60 })
	}).pipe(Effect.withSpan("setPrinterBaseline"))
