import { Cause, Effect, Option } from "effect"
import type { AmsUnitReading } from "../../domain/models/ams-unit"
import type { PrinterEvent } from "../../domain/models/printer-report"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { applyUnitReports } from "../../domain/services/ams-units"
import { type DryingWatch, noWatch, watchDrying } from "../../domain/services/drying-cycle"
import {
	type HumidityWatch,
	noHumidityWatch,
	watchHumidity,
} from "../../domain/services/humidity-watch"
import { alertAmsHumidity } from "./alert-ams-humidity"
import { noteFailure } from "./failure-log"
import { stampDriedSpools } from "./stamp-dried-spools"

// The humidity limit is read from the settings this often, because every report would query the database.
const limitReadMs = 60_000

export type FollowedUnits = {
	readonly readings: ReadonlyArray<AmsUnitReading>
	readonly drying: DryingWatch
	readonly wet: HumidityWatch
	readonly limit: Option.Option<{ readonly percent: Option.Option<number>; readonly readAt: Date }>
}

export const noUnits: FollowedUnits = {
	readings: [],
	drying: noWatch,
	wet: noHumidityWatch,
	limit: Option.none(),
}

const logged = (doing: string) =>
	Effect.catchCauseIf(
		(cause: Cause.Cause<unknown>) => !Cause.hasInterrupts(cause),
		(cause: Cause.Cause<unknown>) => noteFailure("printer-listener", doing, cause),
	)

const readLimit = (known: FollowedUnits["limit"], now: Date) =>
	Effect.gen(function* () {
		if (Option.exists(known, ({ readAt }) => now.getTime() - readAt.getTime() < limitReadMs)) {
			return known
		}

		const settings = yield* AlertSettingsRepository
		const { humidityLimitPercent } = yield* settings.find()

		return Option.some({ percent: humidityLimitPercent, readAt: now })
	}).pipe(
		Effect.catchCause((cause) =>
			noteFailure("printer-listener", "read the humidity limit", cause).pipe(Effect.as(known)),
		),
	)

// Follows what each AMS unit reports. A cycle that ends is dated onto its spools, and a unit that stays above the humidity limit is alerted. A write that fails is only logged, and a lost connection forgets what was watched, because a cycle that ended unseen counts for nothing.
export const followUnits = (followed: FollowedUnits, event: PrinterEvent, now: Date) =>
	Effect.gen(function* () {
		if (event._tag === "Connected") return noUnits

		if (event._tag !== "Reported" || followed.readings.length + (event.units?.length ?? 0) === 0) {
			return followed
		}

		const readings = applyUnitReports(followed.readings, event.units ?? [])
		const reported = readings.filter(({ unit }) =>
			(event.units ?? []).some((report) => report.unit === unit),
		)
		const [drying, ended] = watchDrying(followed.drying, reported, now)

		if (ended.length > 0) {
			yield* stampDriedSpools(ended).pipe(logged("date the dried spools"))
		}

		const limit = yield* readLimit(followed.limit, now)
		const percent = Option.flatMap(limit, (known) => known.percent)
		const [wet, over] = watchHumidity(followed.wet, readings, percent, now)

		if (Option.isSome(percent) && over.length > 0) {
			yield* alertAmsHumidity(over, percent.value).pipe(logged("alert the humidity"))
		}

		return { readings, drying, wet, limit }
	})
