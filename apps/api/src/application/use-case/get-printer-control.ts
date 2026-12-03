import { Effect } from "effect"
import { PrinterControlStatus } from "../../domain/models/printer-command"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { PrinterControl } from "../../domain/services/printer-control"

export const getPrinterControl = Effect.gen(function* () {
	const control = yield* PrinterControl
	const commands = yield* PrinterCommands

	return new PrinterControlStatus({ setUp: control.setUp, command: yield* commands.latest })
})
