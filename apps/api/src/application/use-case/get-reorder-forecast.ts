import { Effect } from "effect"
import type { ReorderForecast } from "../../domain/models/reorder"
import type { FilamentKey } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { ReorderSettingsRepository } from "../../domain/repositories/reorder-settings-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { reorderForecast, windowDays } from "../../domain/services/reorder-forecast"

export const getReorderForecast: Effect.Effect<
	ReorderForecast,
	DbError,
	| FilamentRepository
	| PlateRepository
	| PrintJobRepository
	| QueueRepository
	| ReorderSettingsRepository
	| SpoolRepository
> = Effect.gen(function* () {
	const now = new Date()
	const filaments = yield* (yield* FilamentRepository).findAll()
	const spools = yield* (yield* SpoolRepository).findAll({})
	const settings = yield* (yield* ReorderSettingsRepository).find()
	const jobs = yield* (yield* PrintJobRepository).findAll({
		startedFrom: new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000),
	})
	const queued = (yield* (yield* QueueRepository).findActive()).filter(
		({ status }) => status === "queued",
	)
	const plates = yield* (yield* PlateRepository).findAll({})
	const queueNeed = new Map<FilamentKey, number>()

	for (const entry of queued) {
		const plate = plates.find(
			({ id }) => entry.plateId._tag === "Some" && id === entry.plateId.value,
		)

		for (const { filamentKey, grams } of plate?.filaments ?? []) {
			queueNeed.set(filamentKey, (queueNeed.get(filamentKey) ?? 0) + grams)
		}
	}

	return reorderForecast({ filaments, spools, jobs, queueNeed, settings, now })
}).pipe(Effect.withSpan("getReorderForecast"))
