import type { Duration, Option } from "effect"
import type { ActionKind } from "../models/action"
import { waitAfterAttempt } from "./settle-schedule"

// What a kind of action must state before it is built: why a repeat is harmless, how often it is tried, and what is told when it gives up.
export type ActionRule = {
	readonly repeatIsHarmless: string
	// The wait after each failed attempt. None ends the action.
	readonly waitAfter: (attempts: number) => Option.Option<Duration.Duration>
	readonly whenItGivesUp: string
}

export const ruleFor = (kind: ActionKind): ActionRule => {
	switch (kind) {
		case "move_queue_entry":
			return {
				repeatIsHarmless: "An entry already printing is left as it is.",
				waitAfter: waitAfterAttempt,
				whenItGivesUp: "The queue entry of the run stays waiting.",
			}
		default: {
			const _exhaustive: never = kind

			return _exhaustive
		}
	}
}
