import { DateTime, Option } from "effect"
import type { Action, ActionState } from "../models/action"
import { ruleFor } from "./action-rules"

export type Outcome = {
	readonly state: ActionState
	readonly nextAttemptAt: Option.Option<Date>
	readonly lastError: Option.Option<string>
}

// What a failed attempt leaves. The attempt was counted when it started.
export const afterFailure = (
	action: Pick<Action, "kind" | "attempts">,
	now: Date,
	reason: string,
): Outcome =>
	Option.match(ruleFor(action.kind).waitAfter(action.attempts), {
		onNone: () => ({
			state: "gave_up",
			nextAttemptAt: Option.none(),
			lastError: Option.some(reason),
		}),
		onSome: (wait) => ({
			state: "trying_again",
			nextAttemptAt: Option.some(
				DateTime.toDateUtc(DateTime.addDuration(DateTime.fromDateUnsafe(now), wait)),
			),
			lastError: Option.some(reason),
		}),
	})
