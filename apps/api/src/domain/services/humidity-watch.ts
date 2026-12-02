import { Option } from "effect"
import type { AmsUnitName, AmsUnitReading } from "../models/ams-unit"

// The AMS reads wetter right after a drying cycle, and a lid opened for a moment lets damp air in, so a unit must stay above the limit this long.
export const wetMinutes = 15

// When each unit first read above the limit, for the units that still do.
export type HumidityWatch = ReadonlyMap<AmsUnitName, Date>

export const noHumidityWatch: HumidityWatch = new Map()

export type WetUnit = {
	readonly unit: AmsUnitName
	readonly percent: number
	readonly since: Date
	readonly minutes: number
}

const isHeating = (reading: AmsUnitReading) =>
	Option.exists(
		reading.dryPhase,
		(phase) =>
			phase === "checking" || phase === "drying" || phase === "cooling" || phase === "stopping",
	)

// A unit counts as wet while it reads above the limit and does not dry. A reading while it heats or cools starts nothing and forgets what came before, because the unit is wetter while warm.
export const watchHumidity = (
	watch: HumidityWatch,
	units: ReadonlyArray<AmsUnitReading>,
	limit: Option.Option<number>,
	now: Date,
): readonly [HumidityWatch, ReadonlyArray<WetUnit>] => {
	const next = new Map<AmsUnitName, Date>()
	const wet: Array<WetUnit> = []

	for (const reading of units) {
		const percent = Option.getOrUndefined(reading.humidityPercent)

		if (percent === undefined || Option.isNone(limit) || isHeating(reading)) continue

		if (percent <= limit.value) continue

		const since = watch.get(reading.unit) ?? now
		const minutes = Math.floor((now.getTime() - since.getTime()) / 60_000)

		next.set(reading.unit, since)

		if (minutes >= wetMinutes) wet.push({ unit: reading.unit, percent, since, minutes })
	}

	return [next, wet]
}
