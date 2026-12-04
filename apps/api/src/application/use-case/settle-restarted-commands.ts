import { DateTime, Effect, Option } from "effect"
import { serverRestarted } from "../../domain/models/driver-failure"
import { PrintStart } from "../../domain/models/print-start"
import { PrinterCommand } from "../../domain/models/printer-command"
import { StudioJob } from "../../domain/models/studio-job"
import { isInProgress, PrintStarts } from "../../domain/services/print-starts"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { StudioJobs } from "../../domain/services/studio-jobs"
import { failureOnTimeout } from "./send-printer-command"
import { readPrinterFirst } from "./start-print"

// The fibers that waited for the printer's proof died with the last server, so nothing else would ever settle what they left waiting.
export const settleRestartedCommands = Effect.gen(function* () {
	const jobs = yield* StudioJobs
	const commands = yield* PrinterCommands
	const starts = yield* PrintStarts
	const settledAt = Option.some(yield* DateTime.nowAsDate)
	const job = Option.filter(yield* jobs.latest, ({ state }) => state === "pending")
	const command = Option.filter(yield* commands.latest, ({ state }) => state === "pending")
	const start = Option.filter(yield* starts.latest, isInProgress)

	if (Option.isSome(job))
		yield* jobs.settle(
			job.value.id,
			(pending) =>
				new StudioJob({
					...pending,
					state: "failed",
					error: Option.some(
						serverRestarted({
							retry: "safe",
							fix: "Read the slot or Studio's presets in spooled, then send the job again if it did not take",
						}),
					),
					settledAt,
				}),
		)

	if (Option.isSome(command))
		yield* commands.settle(
			command.value.id,
			(pending) =>
				new PrinterCommand({
					...pending,
					state: "failed",
					error: Option.some(serverRestarted(failureOnTimeout(pending.order))),
					settledAt,
				}),
		)

	if (Option.isSome(start))
		yield* starts.update(
			start.value.id,
			(current) =>
				new PrintStart({
					...current,
					state: "failed",
					error: Option.some(serverRestarted({ retry: "never", fix: readPrinterFirst })),
					settledAt,
				}),
		)
})
