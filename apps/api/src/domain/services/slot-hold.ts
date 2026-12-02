import { Data, Option } from "effect"
import type { PrinterSlot } from "../models/printer-slot"

// How long a slot that looks empty keeps its spool.
export const holdMs = 2 * 60 * 1000

// A slot that has not been written for this long was not heard from, so the wait starts again. The printer sends a full report about once a second, and a longer silence is a dropped connection or a restart.
export const silenceMs = 30 * 1000

// A slot is written at most this often while it waits.
export const touchMs = 5 * 1000

export type HoldStep = Data.TaggedEnum<{
	// The wait starts, or starts again after a silence.
	Begin: Record<never, never>
	// The wait goes on. The slot is written so that the next report can tell the printer is still heard.
	Touch: Record<never, never>
	// The wait goes on, and nothing needs to be written.
	Keep: Record<never, never>
	// The slot still looks empty after the wait, so the spool goes.
	Release: Record<never, never>
}>
export const HoldStep = Data.taggedEnum<HoldStep>()

// What an empty report does to a slot that holds a spool.
export const holdStep = (slot: PrinterSlot, now: Date): HoldStep => {
	if (Option.isNone(slot.emptySince)) return HoldStep.Begin()

	if (now.getTime() - slot.updatedAt.getTime() > silenceMs) return HoldStep.Begin()

	if (now.getTime() - slot.emptySince.value.getTime() >= holdMs) return HoldStep.Release()

	return now.getTime() - slot.updatedAt.getTime() >= touchMs ? HoldStep.Touch() : HoldStep.Keep()
}
