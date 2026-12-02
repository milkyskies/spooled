import { Cause, Effect, Layer, Schedule } from "effect"
import { runDueActions } from "../../application/use-case/run-due-actions"

// How long a new action can wait before a worker sees it.
const runInterval = "2 seconds"

const running = runDueActions.pipe(
	// A round that fails is made again at the next interval.
	Effect.catchCauseIf(
		(cause) => !Cause.hasInterrupts(cause),
		(cause) => Effect.logError("could not run the actions", cause),
	),
	Effect.repeat(Schedule.spaced(runInterval)),
)

export const ActionRunnerLive = Layer.effectDiscard(Effect.forkScoped(running))
