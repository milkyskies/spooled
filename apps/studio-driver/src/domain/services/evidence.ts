import { Context, type Effect } from "effect"
import type { FailureDetail } from "../models/failure"

// Saves what Studio showed when a command failed: a screenshot, the accessibility tree and the text Vision reads of each window on screen. The answer names the saved files, ready to join a failure's detail. Saving never fails a command; a save that goes wrong is reported in the answer instead.
export class Evidence extends Context.Service<
	Evidence,
	{ readonly capture: (label: string) => Effect.Effect<FailureDetail> }
>()("Evidence") {}
