import { DateTime, Effect, Layer } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import { DriverFailureRecord } from "../../domain/models/driver-failure-record"
import type { AlertRepository } from "../../domain/repositories/alert-repository"
import type { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { DriverFailureRepository } from "../../domain/repositories/driver-failure-repository"
import { Transactor } from "../../domain/repositories/transactor"
import type { AlertChannel } from "../../domain/services/alert-channel"
import { alertKeys } from "../../domain/services/alert-keys"
import { DriverFailureLog } from "../../domain/services/driver-failure-log"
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

export const DriverFailureLogLive = Layer.effect(
	DriverFailureLog,
	Effect.gen(function* () {
		const repository = yield* DriverFailureRepository
		const context = yield* Effect.context<
			Transactor | IdGenerator | AlertChannel | AlertRepository | AlertSettingsRepository
		>()

		return DriverFailureLog.of({
			latest: (limit) => repository.latest(limit),
			record: (command, failure) =>
				Effect.gen(function* () {
					const transactor = yield* Transactor
					const ids = yield* IdGenerator
					const at = yield* DateTime.nowAsDate
					const id = yield* ids.nextId()

					yield* transactor.run(
						Effect.gen(function* () {
							yield* repository.insert(
								new DriverFailureRecord({ id, at, command: loggable(command), failure }),
							)

							// A control the driver cannot find stays gone until the driver's code changes, so the owner hears of it at once.
							if (failure.kind === "ControlMissing")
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
						Effect.logError("could not record a failed driver command", error),
					),
					Effect.provide(context),
				),
		})
	}),
)
