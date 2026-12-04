import { DateTime, Effect, Option } from "effect"
import type { PrinterReading } from "../../domain/models/live-printer-status"
import { PrinterCommand } from "../../domain/models/printer-command"
import { orderOf, reportShows } from "../../domain/services/printer-command-effect"
import { PrinterCommands } from "../../domain/services/printer-commands"

// Called with every reading built from a printer report. A report that shows the effect with no command pending changes nothing.
export const confirmPrinterCommand = (reading: PrinterReading) =>
	Effect.gen(function* () {
		const commands = yield* PrinterCommands
		const latest = yield* commands.latest
		const confirmed = Option.filter(
			latest,
			(command) =>
				command.state === "pending" &&
				Option.exists(orderOf(command), (order) => reportShows(order, reading)),
		)

		if (Option.isNone(confirmed)) return

		const settledAt = yield* DateTime.nowAsDate

		yield* commands.settle(
			confirmed.value.id,
			(pending) =>
				new PrinterCommand({
					...pending,
					state: "confirmed",
					settledAt: Option.some(settledAt),
				}),
		)
	})
