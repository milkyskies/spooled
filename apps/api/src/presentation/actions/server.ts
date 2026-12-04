import { Effect, Layer, Schedule } from "effect"
import { keepFailures } from "../../application/use-case/failure-log"
import { runDueActions } from "../../application/use-case/run-due-actions"

// How long a new action can wait before a worker sees it.
const runInterval = "2 seconds"

const running = runDueActions.pipe(
	keepFailures("actions", "run the actions"),
	Effect.repeat(Schedule.spaced(runInterval)),
)

export const ActionRunnerLive = Layer.effectDiscard(Effect.forkScoped(running))
