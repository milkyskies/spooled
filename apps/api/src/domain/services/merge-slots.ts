import { Option } from "effect"
import type { SlotLoad } from "../models/slot-load"

// A spool swapped during a print must not take the print's grams, so the spool a slot held at the start stands. A slot the printer left in question by the end is still asked about.
export const mergeSlots = (
	atStart: ReadonlyArray<SlotLoad>,
	atEnd: ReadonlyArray<SlotLoad>,
): ReadonlyArray<SlotLoad> => {
	const started = new Map(atStart.map((load) => [load.slot, load]))

	return atEnd.map((end) =>
		Option.fromUndefinedOr(started.get(end.slot)).pipe(
			Option.filter((start) => Option.isSome(start.spoolId) && end.assignment !== "asked"),
			Option.getOrElse(() => end),
		),
	)
}
