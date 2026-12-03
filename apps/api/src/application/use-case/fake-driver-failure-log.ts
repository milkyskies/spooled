import { Effect, Layer, Ref } from "effect"
import type { DriverFailure } from "../../domain/models/driver-failure"
import { DriverFailureLog } from "../../domain/services/driver-failure-log"
import type { DriverCommand } from "../../domain/services/printer-control"

export type LoggedFailure = { readonly command: DriverCommand; readonly failure: DriverFailure }

// A failure log that keeps what it is told in a Ref, for tests that check what was recorded.
export const memoryDriverFailureLog = (logged: Ref.Ref<ReadonlyArray<LoggedFailure>>) =>
	Layer.succeed(DriverFailureLog, {
		record: (command, failure) => Ref.update(logged, (all) => [...all, { command, failure }]),
		latest: () => Effect.succeed([]),
	})

export const DriverFailureLogDiscard = Layer.succeed(DriverFailureLog, {
	record: () => Effect.void,
	latest: () => Effect.succeed([]),
})
