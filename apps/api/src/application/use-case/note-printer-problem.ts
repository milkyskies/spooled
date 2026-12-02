import { Effect, Option } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { AlertChannel } from "../../domain/services/alert-channel"
import { alertKeys } from "../../domain/services/alert-keys"
import { ProblemReading } from "../../domain/services/printer-problem"
import { raiseAlert } from "./raise-alert"

const noteReading = (reading: ProblemReading) =>
	ProblemReading.$match(reading, {
		Unknown: () => Effect.void,
		Clear: () =>
			Effect.gen(function* () {
				const alerts = yield* AlertRepository

				yield* alerts.close(alertKeys.problems, Option.none())
			}),
		Listed: ({ code, stopped, plate }) =>
			Effect.gen(function* () {
				const alerts = yield* AlertRepository
				const transactor = yield* Transactor
				const key = alertKeys.problem(code)
				const announce = raiseAlert({
					event: "printerProblem",
					key,
					subject: AlertSubject.cases.PrinterProblem.make({ plate, code }),
				})

				yield* transactor.run(
					alerts
						.close(alertKeys.problems, Option.some(key))
						.pipe(Effect.andThen(stopped ? announce : Effect.void)),
				)
			}),
	})

// Announces an error that has stopped the printer, once until the printer stops listing it.
export const notePrinterProblem = (reading: ProblemReading) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel

		if (Option.isNone(channel.publicKey)) return

		yield* noteReading(reading)
	})
