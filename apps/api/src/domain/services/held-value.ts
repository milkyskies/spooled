import { type Equivalence, Option } from "effect"
import { HeldValue } from "../models/held-value"

export const valueIn = <A>(held: HeldValue<A>): Option.Option<A> =>
	HeldValue.$match(held, {
		Unknown: () => Option.none<A>(),
		Provisional: ({ value }) => Option.some(value),
		Confirmed: ({ value }) => Option.some(value),
	})

// A value as a run takes it from what the printer showed when the run appeared.
export const provisional = <A>(shown: Option.Option<A>): HeldValue<A> =>
	Option.match(shown, {
		onNone: () => HeldValue.Unknown(),
		onSome: (value) => HeldValue.Provisional({ value }),
	})

// What the printer showed before a run. The outer option is none when spooled did not see that, and the inner one when the printer showed no value.
export type Before<A> = Option.Option<Option.Option<A>>

// True when spooled saw what the printer showed before the run, and the value is not it.
const isNewSince = <A>(before: Before<A>, value: A, same: Equivalence.Equivalence<A>) =>
	Option.exists(before, (shown) => !Option.exists(shown, (earlier) => same(earlier, value)))

type Intake<A> = {
	readonly reported: Option.Option<A>
	readonly before: Before<A>
	readonly same: Equivalence.Equivalence<A>
	// True while the printer's state is RUNNING.
	readonly isRunning: boolean
	readonly isPastFirstLayer: boolean
}

// What a run holds after a message of its print. The printer can still show the previous print's value as the next one starts to run, so a value is confirmed only when it is new since then, or once the first layer is behind.
export const takeIn = <A>(
	held: HeldValue<A>,
	{ reported, before, same, isRunning, isPastFirstLayer }: Intake<A>,
): HeldValue<A> => {
	const taken = (value: A) =>
		isPastFirstLayer || (isRunning && isNewSince(before, value, same))
			? HeldValue.Confirmed({ value })
			: HeldValue.Provisional({ value })

	return HeldValue.$match(held, {
		Unknown: () => Option.match(reported, { onNone: () => held, onSome: taken }),
		Provisional: ({ value }) => taken(Option.getOrElse(reported, () => value)),
		Confirmed: () => held,
	})
}

// Over one connection only a confirmed value tells prints apart. A provisional one gives way to the next value.
export const isReplacedPrint = <A>(
	held: HeldValue<A>,
	reported: Option.Option<A>,
	same: Equivalence.Equivalence<A>,
) =>
	HeldValue.$match(held, {
		Unknown: () => false,
		Provisional: () => false,
		Confirmed: ({ value }) => Option.exists(reported, (other) => !same(value, other)),
	})

// The value that can name or time the run: any but a provisional one that is known to be what the printer showed before it.
export const ownValue = <A>(
	held: HeldValue<A>,
	before: Before<A>,
	same: Equivalence.Equivalence<A>,
): Option.Option<A> =>
	HeldValue.$match(held, {
		Unknown: () => Option.none<A>(),
		Provisional: ({ value }) =>
			Option.exists(before, (shown) => Option.exists(shown, (earlier) => same(earlier, value)))
				? Option.none<A>()
				: Option.some(value),
		Confirmed: ({ value }) => Option.some(value),
	})

// The value that is known not to be the previous print's.
export const shownOwnValue = <A>(
	held: HeldValue<A>,
	before: Before<A>,
	same: Equivalence.Equivalence<A>,
): Option.Option<A> =>
	HeldValue.$match(held, {
		Unknown: () => Option.none<A>(),
		Provisional: ({ value }) =>
			isNewSince(before, value, same) ? Option.some(value) : Option.none<A>(),
		Confirmed: ({ value }) => Option.some(value),
	})
