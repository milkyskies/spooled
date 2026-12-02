import { Option } from "effect"
import type { AmsUnitName, AmsUnitReading, DryPhase } from "../models/ams-unit"

// A cycle that ends within this many minutes of its countdown reaching zero has run to its end.
const nearEndMinutes = 5

type Cycle = {
	// True when the unit was seen resting before the cycle began, so the whole cycle was watched.
	readonly startedSeen: boolean
	readonly startedAt: Date
	// The longest countdown seen while drying, which is the length of the cycle as far as it is known.
	readonly lengthMinutes: number
	// The countdown at the last report made while drying.
	readonly minutesLeft: number
	readonly lastDryingAt: Date
}

export type DryingWatch = {
	readonly phases: ReadonlyMap<AmsUnitName, DryPhase>
	readonly cycles: ReadonlyMap<AmsUnitName, Cycle>
}

export const noWatch: DryingWatch = { phases: new Map(), cycles: new Map() }

const isLive = (phase: DryPhase) =>
	phase === "checking" || phase === "drying" || phase === "cooling" || phase === "stopping"

const minutesBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 60_000

// A cycle is stamped when its countdown reached the end, or when it was watched from its start for at least half of its length. A cycle first seen under way is stamped only for the first reason, because its start is unknown.
const ranEnough = (cycle: Cycle) =>
	cycle.minutesLeft <= nearEndMinutes ||
	(cycle.startedSeen &&
		cycle.lengthMinutes > 0 &&
		minutesBetween(cycle.startedAt, cycle.lastDryingAt) >= cycle.lengthMinutes / 2)

const begun = (before: Option.Option<DryPhase>, now: Date): Cycle => ({
	startedSeen: Option.contains(before, "off"),
	startedAt: now,
	lengthMinutes: 0,
	minutesLeft: Number.POSITIVE_INFINITY,
	lastDryingAt: now,
})

const counted = (cycle: Cycle, reading: AmsUnitReading, now: Date): Cycle => {
	const left = Option.filter(reading.dryMinutesLeft, (minutes) => minutes > 0)

	if (!Option.contains(reading.dryPhase, "drying") || Option.isNone(left)) return cycle

	return {
		...cycle,
		lengthMinutes: Math.max(cycle.lengthMinutes, left.value),
		minutesLeft: left.value,
		lastDryingAt: now,
	}
}

type Step = readonly [DryingWatch, ReadonlyArray<AmsUnitName>]

// Follows each unit's phase and returns the units whose drying cycle just ended after running long enough to count. A cycle that ends in a fault is not counted.
export const watchDrying = (
	watch: DryingWatch,
	units: ReadonlyArray<AmsUnitReading>,
	now: Date,
): Step =>
	units.reduce<Step>(
		([held, stamped], reading) => {
			const phase = reading.dryPhase

			if (Option.isNone(phase)) return [held, stamped]

			const before = Option.fromNullishOr(held.phases.get(reading.unit))
			const cycle = Option.fromNullishOr(held.cycles.get(reading.unit))
			const phases = new Map(held.phases).set(reading.unit, phase.value)
			const cycles = new Map(held.cycles)

			if (!isLive(phase.value)) {
				cycles.delete(reading.unit)

				const counts = phase.value === "off" && Option.exists(cycle, ranEnough)

				return [{ phases, cycles }, counts ? [...stamped, reading.unit] : stamped]
			}

			cycles.set(
				reading.unit,
				counted(
					Option.getOrElse(cycle, () => begun(before, now)),
					reading,
					now,
				),
			)

			return [{ phases, cycles }, stamped]
		},
		[watch, []],
	)
