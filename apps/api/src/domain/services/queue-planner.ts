import { Option } from "effect"
import type { ClockTime } from "../models/alert-settings"
import type { CalendarDate } from "../models/values"
import { japanDate, japanMinuteOfDay, nextJapanClock } from "./japan-date"

// A drag by the owner. A place counts from 1 at the front of the queue. A start time is the earliest the run may start.
export type PlanPin =
	| { readonly kind: "place"; readonly place: number }
	| { readonly kind: "startAt"; readonly notBefore: Date }

export type PlanRun<Id> = {
	readonly id: Id
	readonly minutes: number
	readonly dueOn: Option.Option<CalendarDate>
	readonly pin: Option.Option<PlanPin>
}

// The hours in Japan time in which the owner can clear the plate and start a run. A start equal to the end means any hour.
export type OwnerHours = { readonly start: ClockTime; readonly end: ClockTime }

export type PlanInput<Id> = {
	readonly now: Date
	// When the print on the printer finishes. None when the printer is free.
	readonly busyUntil: Option.Option<Date>
	// Runs listed earlier win a tie.
	readonly runs: ReadonlyArray<PlanRun<Id>>
	readonly hours: OwnerHours
	// Minutes to clear the plate between two runs.
	readonly gapMinutes: number
}

export type PlannedTimes<Id> = {
	readonly id: Id
	readonly startAt: Date
	readonly finishAt: Date
	// Finishing on the due day in Japan is still in time.
	readonly late: boolean
}

// Time inside the owner's hours when the printer waits for a pinned run although it could print.
export type IdleBlock = { readonly startAt: Date; readonly endAt: Date }

export type QueueTimesPlan<Id> = {
	readonly runs: ReadonlyArray<PlannedTimes<Id>>
	readonly idle: ReadonlyArray<IdleBlock>
}

type Clock = {
	// The earliest moment at or after the given one when the owner can start a run.
	readonly nextStart: (from: Date) => Date
	// The end of the owner's hours that contains the given start.
	readonly closesAfter: (start: Date) => Date
}

const minuteOf = (time: ClockTime) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

const addMinutes = (moment: Date, minutes: number) => new Date(moment.getTime() + minutes * 60_000)

const later = (left: Date, right: Date) => new Date(Math.max(left.getTime(), right.getTime()))

const ownerClock = (hours: OwnerHours): Clock => {
	const open = minuteOf(hours.start)
	const close = minuteOf(hours.end)
	// The last start may fall on the closing minute itself.
	const isOpen = (minute: number) =>
		open < close ? minute >= open && minute <= close : minute >= open || minute <= close

	if (open === close) {
		return { nextStart: (from) => from, closesAfter: () => new Date(8_640_000_000_000_000) }
	}

	return {
		nextStart: (from) => (isOpen(japanMinuteOfDay(from)) ? from : nextJapanClock(from, open)),
		closesAfter: (start) => nextJapanClock(start, close),
	}
}

type State<Id> = {
	readonly ready: Date
	readonly placed: number
	readonly remaining: ReadonlyArray<PlanRun<Id>>
}

type Step<Id> = { readonly run: PlanRun<Id>; readonly startAt: Date }

type Chooser<Id> = (
	state: State<Id>,
	start: Date,
	free: ReadonlyArray<PlanRun<Id>>,
) => PlanRun<Id> | undefined

const isLate = (run: PlanRun<unknown>, finishAt: Date) =>
	Option.exists(run.dueOn, (dueOn) => japanDate(finishAt) > dueOn)

const dueKey = (run: PlanRun<unknown>) => Option.getOrElse(run.dueOn, () => "9999-99-99")

const byDue =
	<Id>(runs: ReadonlyArray<PlanRun<Id>>) =>
	(left: PlanRun<Id>, right: PlanRun<Id>) => {
		const due = dueKey(left).localeCompare(dueKey(right))

		return due !== 0 ? due : runs.indexOf(left) - runs.indexOf(right)
	}

const placeOf = (run: PlanRun<unknown>) =>
	Option.match(run.pin, {
		onNone: () => Option.none<number>(),
		onSome: (pin) => (pin.kind === "place" ? Option.some(pin.place) : Option.none()),
	})

const notBeforeOf = (run: PlanRun<unknown>) =>
	Option.match(run.pin, {
		onNone: () => Option.none<Date>(),
		onSome: (pin) => (pin.kind === "startAt" ? Option.some(pin.notBefore) : Option.none()),
	})

// Picks the next run and its start. Pinned runs come first when their place or time comes, and the chooser picks among the free runs that fit before the next pinned start.
const nextStep = <Id>(
	state: State<Id>,
	clock: Clock,
	gapMinutes: number,
	choose: Chooser<Id>,
): Step<Id> | undefined => {
	const earliest = clock.nextStart(state.ready)
	const placeHere = state.remaining.find((run) => Option.contains(placeOf(run), state.placed + 1))

	if (placeHere !== undefined) return { run: placeHere, startAt: earliest }

	const timed = state.remaining
		.flatMap((run) =>
			Option.match(notBeforeOf(run), {
				onNone: () => [],
				onSome: (notBefore) => [{ run, startAt: clock.nextStart(later(notBefore, earliest)) }],
			}),
		)
		.toSorted((left, right) => left.startAt.getTime() - right.startAt.getTime())
	const [nextTimed] = timed

	if (nextTimed !== undefined && nextTimed.startAt <= earliest) {
		return { run: nextTimed.run, startAt: earliest }
	}

	const free = state.remaining.filter((run) => Option.isNone(run.pin))
	const fitting =
		nextTimed === undefined
			? free
			: free.filter(
					(run) =>
						clock.nextStart(addMinutes(earliest, run.minutes + gapMinutes)) <= nextTimed.startAt,
				)

	const chosen = choose(state, earliest, fitting)

	if (chosen !== undefined) return { run: chosen, startAt: earliest }

	if (nextTimed !== undefined) return nextTimed

	// Only runs pinned to a place past the end of the queue are left, and they keep their order.
	const [nextPlaced] = state.remaining.toSorted(
		(left, right) =>
			Option.getOrElse(placeOf(left), () => 0) - Option.getOrElse(placeOf(right), () => 0),
	)

	if (nextPlaced === undefined) return undefined

	return { run: nextPlaced, startAt: earliest }
}

const advance = <Id>(state: State<Id>, step: Step<Id>, gapMinutes: number): State<Id> => ({
	ready: addMinutes(step.startAt, step.run.minutes + gapMinutes),
	placed: state.placed + 1,
	remaining: state.remaining.filter((run) => run !== step.run),
})

const simulate = <Id>(
	state: State<Id>,
	clock: Clock,
	gapMinutes: number,
	choose: Chooser<Id>,
): ReadonlyArray<Step<Id>> => {
	const steps: Array<Step<Id>> = []
	let current = state

	for (;;) {
		const step = nextStep(current, clock, gapMinutes, choose)

		if (step === undefined) return steps

		steps.push(step)
		current = advance(current, step, gapMinutes)
	}
}

type Lateness = { readonly runs: number; readonly minutes: number }

const minutesPastDueDay = (run: PlanRun<unknown>, finishAt: Date) =>
	Option.match(run.dueOn, {
		onNone: () => 0,
		onSome: (dueOn) => {
			const dueDayEnds = new Date(`${dueOn}T00:00:00+09:00`).getTime() + 24 * 60 * 60_000

			return Math.max(0, (finishAt.getTime() - dueDayEnds) / 60_000)
		},
	})

const latenessOf = <Id>(steps: ReadonlyArray<Step<Id>>): Lateness =>
	steps.reduce(
		(total, step) => {
			const finishAt = addMinutes(step.startAt, step.run.minutes)

			return isLate(step.run, finishAt)
				? { runs: total.runs + 1, minutes: total.minutes + minutesPastDueDay(step.run, finishAt) }
				: total
		},
		{ runs: 0, minutes: 0 },
	)

const noWorse = (candidate: Lateness, baseline: Lateness) =>
	candidate.runs < baseline.runs ||
	(candidate.runs === baseline.runs && candidate.minutes <= baseline.minutes)

const earliestDueFirst =
	<Id>(runs: ReadonlyArray<PlanRun<Id>>): Chooser<Id> =>
	(_state, _start, free) =>
		free.toSorted(byDue(runs))[0]

// Due dates first: a run may go next only when the rest, taken earliest due first, ends with no more late runs, and no more minutes late, than taking everything earliest due first. Among those, the night gets the longest run, and shorter runs that still leave a start before the hours close go first, soonest due and then shortest first.
const fillTheNights =
	<Id>(runs: ReadonlyArray<PlanRun<Id>>, clock: Clock, gapMinutes: number): Chooser<Id> =>
	(state, start, free) => {
		const edd = earliestDueFirst(runs)
		const anyDue = state.remaining.some((run) => Option.isSome(run.dueOn))
		const baseline = latenessOf(anyDue ? simulate(state, clock, gapMinutes, edd) : [])
		const keepsDueDates = free.filter((run) => {
			if (!anyDue) return true

			const step = { run, startAt: start }
			const rest = simulate(advance(state, step, gapMinutes), clock, gapMinutes, edd)

			return noWorse(latenessOf([step, ...rest]), baseline)
		})
		const allowed = keepsDueDates.length > 0 ? keepsDueDates : free
		const [night] = allowed.toSorted(
			(left, right) => right.minutes - left.minutes || byDue(runs)(right, left),
		)
		const closes = clock.closesAfter(start)
		const [daytime] = allowed
			.filter((run) => run !== night && addMinutes(start, run.minutes + gapMinutes) <= closes)
			.toSorted((left, right) => {
				const due = dueKey(left).localeCompare(dueKey(right))

				return due !== 0 ? due : left.minutes - right.minutes || byDue(runs)(left, right)
			})

		return daytime ?? night
	}

const idleBetween = (from: Date, until: Date, clock: Clock): ReadonlyArray<IdleBlock> => {
	const blocks: Array<IdleBlock> = []
	let cursor = from

	while (cursor < until) {
		const opens = clock.nextStart(cursor)

		if (opens >= until) break

		const closes = clock.closesAfter(opens)
		const endAt = closes < until ? closes : until

		if (endAt > opens) blocks.push({ startAt: opens, endAt })

		cursor = endAt > opens ? endAt : addMinutes(opens, 1)
	}

	return blocks
}

// The owner clears every plate and starts every run by hand, so a run starts only inside the owner's hours, after the gap for clearing the plate. It may run and finish outside them.
export const planQueueTimes = <Id>(input: PlanInput<Id>): QueueTimesPlan<Id> => {
	const clock = ownerClock(input.hours)
	const ready = Option.match(input.busyUntil, {
		onNone: () => input.now,
		onSome: (until) => addMinutes(later(until, input.now), input.gapMinutes),
	})
	const start: State<Id> = { ready, placed: 0, remaining: input.runs }
	const steps = simulate(
		start,
		clock,
		input.gapMinutes,
		fillTheNights(input.runs, clock, input.gapMinutes),
	)

	const runs = steps.map((step) => {
		const finishAt = addMinutes(step.startAt, step.run.minutes)

		return { id: step.run.id, startAt: step.startAt, finishAt, late: isLate(step.run, finishAt) }
	})
	const readyTimes = [ready, ...runs.map((run) => addMinutes(run.finishAt, input.gapMinutes))]
	const idle = runs.flatMap((run, index) =>
		idleBetween(clock.nextStart(readyTimes[index] ?? ready), run.startAt, clock),
	)

	return { runs, idle }
}
