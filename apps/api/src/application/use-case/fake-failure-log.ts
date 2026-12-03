import { Effect, Layer, Ref } from "effect"
import { type FailureEntry, FailureLog } from "../../domain/services/failure-log"

// A failure log that keeps what it is told in a Ref, for tests that check what was recorded.
export const memoryFailureLog = (logged: Ref.Ref<ReadonlyArray<FailureEntry>>) =>
	Layer.succeed(FailureLog, {
		record: (entry) => Ref.update(logged, (all) => [...all, entry]),
		latest: () => Effect.succeed([]),
	})

export const FailureLogDiscard = Layer.succeed(FailureLog, {
	record: () => Effect.void,
	latest: () => Effect.succeed([]),
})
