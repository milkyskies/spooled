import { Cause, Effect } from "effect"
import { noteFailure } from "../../application/use-case/failure-log"
import type { FailureSource } from "../../domain/models/failure-record"

// A background step that fails is made again at its next interval, so its failure goes to the failure log where the owner and the assistants see it, instead of only to the server's output.
export const keepFailures =
	(source: FailureSource, doing: string) =>
	<A, E, R>(self: Effect.Effect<A, E, R>) =>
		self.pipe(
			Effect.catchCauseIf(
				(cause) => !Cause.hasInterrupts(cause),
				(cause) => noteFailure(source, doing, cause),
			),
		)
