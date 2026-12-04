import { Cause, DateTime, Effect, Layer } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import type { DriverFailure } from "../../domain/models/driver-failure"
import { failureOfAnyCause } from "../../domain/models/failure"
import { FailureRecord, type FailureSource } from "../../domain/models/failure-record"
import type { AlertRepository } from "../../domain/repositories/alert-repository"
import type { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { FailureRepository } from "../../domain/repositories/failure-repository"
import { Transactor } from "../../domain/repositories/transactor"
import type { AlertChannel } from "../../domain/services/alert-channel"
import { alertKeys } from "../../domain/services/alert-keys"
import { FailureLog } from "../../domain/services/failure-log"
import { IdGenerator } from "../../domain/services/id-generator"
import type { DriverCommand } from "../../domain/services/printer-control"
import { raiseAlert } from "./raise-alert"

// A signed file link works for minutes and says nothing about what failed, so the log keeps the command without it.
const loggable = (command: DriverCommand): Record<string, unknown> => {
	if ("fileUrl" in command) {
		const { fileUrl: _link, ...rest } = command

		return rest
	}

	return { ...command }
}

export const recordDriverFailure = (command: DriverCommand, failure: DriverFailure) =>
	FailureLog.use((log) => log.record({ source: "driver", context: loggable(command), failure }))

export const listFailures = (limit: number) => FailureLog.use((log) => log.latest(limit))

export const FailureLogLive = Layer.effect(
	FailureLog,
	Effect.gen(function* () {
		const repository = yield* FailureRepository
		const context = yield* Effect.context<
			Transactor | IdGenerator | AlertChannel | AlertRepository | AlertSettingsRepository
		>()

		return FailureLog.of({
			latest: (limit) => repository.latest(limit),
			record: ({ source, context: doing, failure }) =>
				Effect.gen(function* () {
					const transactor = yield* Transactor
					const ids = yield* IdGenerator
					const at = yield* DateTime.nowAsDate
					const id = yield* ids.nextId()

					yield* transactor.run(
						Effect.gen(function* () {
							yield* repository.insert(
								new FailureRecord({ id, at, source, context: { ...doing }, failure }),
							)

							// A control the driver cannot find stays gone until the driver's code changes, so the owner hears of it at once.
							if (source === "driver" && failure.kind === "ControlMissing")
								yield* raiseAlert({
									event: "printerProblem",
									key: alertKeys.studioControl(failure.message),
									subject: AlertSubject.cases.StudioControlMissing.make({
										message: failure.message,
									}),
								})
						}),
					)
				}).pipe(
					Effect.catchTag("DbError", (error) =>
						Effect.logError("could not record a failure", { source, failure }, error),
					),
					Effect.provide(context),
				),
		})
	}),
)

// For work nobody waits on: the server's output gets the whole cause, and the failure log gets what someone has to look at.
export const noteFailure = (
	source: FailureSource,
	doing: string,
	cause: Cause.Cause<unknown>,
	context: Readonly<Record<string, unknown>> = {},
) =>
	Effect.logError(`could not ${doing}`, cause).pipe(
		Effect.annotateLogs(context),
		Effect.andThen(
			FailureLog.use((log) =>
				log.record({ source, context: { doing, ...context }, failure: failureOfAnyCause(cause) }),
			),
		),
	)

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

// A fiber nobody waits on would drop its failure, such as a database that stopped answering, so the failure log keeps it.
export const forkNoted =
	(source: FailureSource, doing: string) =>
	<A, E, R>(effect: Effect.Effect<A, E, R>) =>
		Effect.forkDetach(effect.pipe(keepFailures(source, doing)))
