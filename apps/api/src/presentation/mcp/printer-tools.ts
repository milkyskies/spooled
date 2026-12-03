import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getPrinterControl } from "../../application/use-case/get-printer-control"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import {
	SetChamberLightInput,
	sendPrinterCommand,
} from "../../application/use-case/send-printer-command"
import { LivePrinterStatus } from "../../domain/models/live-printer-status"
import {
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	PrinterControlStatus,
} from "../../domain/models/printer-command"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { IdGenerator } from "../../domain/services/id-generator"
import type { PrinterCommands } from "../../domain/services/printer-commands"
import type { PrinterControl } from "../../domain/services/printer-control"
import type { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import type { PrinterMonitor } from "../../domain/services/printer-monitor"

const GetPrinterStatusTool = Tool.make("GetPrinterStatus", {
	description:
		"Read what the printer is doing right now, from its latest report: state, plate, progress, minutes left, layers, start time and the queue entry being printed, slotLines, which warn when a slot holds fewer grams than the plate needs, and faults, the errors the printer lists now with their code as its screen shows it and Bambu's sentence (text is null when Bambu's table has none). chamberLight is whether the chamber light is on. updatedAt is when the last report arrived. offline means nothing is known: the printer is unreachable or has not reported yet, the listener is not set up, or this server runs over stdio, which has no listener. connected tells an open connection apart from none. A null field is one the printer has not said, and the print fields are all null while offline or idle.",
	success: LivePrinterStatus,
}).annotate(Tool.Readonly, true)

const commandFailures = Schema.Union([
	PrinterControlNotSetUp,
	PrinterCommandWaiting,
	PrinterCommandNotAllowed,
])

const commandResult =
	"Commands go through Bambu Studio on the owner's Mac. The result is the command, pending until a printer report shows the effect. Read GetPrinterCommand a few seconds later: confirmed means the printer's report shows it, failed carries the reason, and a command no report confirms fails after 20 seconds with \"Studio didn't get the command through\". One command waits at a time."

const PausePrintTool = Tool.make("PausePrint", {
	description: `Pause the running print. Refused unless the printer reports a print running. ${commandResult}`,
	success: PrinterCommand,
	failure: commandFailures,
})

const ResumePrintTool = Tool.make("ResumePrint", {
	description: `Resume a paused print. The head moves at once with a hot nozzle, so only resume when the owner has said the printer is clear. Refused unless the printer reports a paused print. ${commandResult}`,
	success: PrinterCommand,
	failure: commandFailures,
})

const StopPrintTool = Tool.make("StopPrint", {
	description: `Stop and cancel the print. It cannot be undone, so only stop when the owner has asked for it. Refused unless a print is running or paused. ${commandResult}`,
	success: PrinterCommand,
	failure: commandFailures,
}).annotate(Tool.Destructive, true)

const SetChamberLightTool = Tool.make("SetChamberLight", {
	description: `Switch the chamber light on or off. During a print, spaghetti detection needs the light on. ${commandResult}`,
	parameters: SetChamberLightInput,
	success: PrinterCommand,
	failure: commandFailures,
})

const GetPrinterCommandTool = Tool.make("GetPrinterCommand", {
	description:
		"Read whether printer control is set up and the latest command sent since the server started, with its state: pending, confirmed or failed with a reason.",
	success: PrinterControlStatus,
}).annotate(Tool.Readonly, true)

export const PrinterToolkit = Toolkit.make(
	GetPrinterStatusTool,
	PausePrintTool,
	ResumePrintTool,
	StopPrintTool,
	SetChamberLightTool,
	GetPrinterCommandTool,
)

export const PrinterToolHandlersLive = PrinterToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PrinterMonitor
			| QueueRepository
			| OrderRepository
			| RunningPrintRepository
			| PrinterSlotRepository
			| SpoolRepository
			| FilamentRepository
			| PrinterErrorTexts
			| PrinterControl
			| PrinterCommands
			| IdGenerator
		>()

		return {
			GetPrinterStatus: () =>
				getPrinterStatus().pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			PausePrint: () => sendPrinterCommand({ kind: "pause" }).pipe(Effect.provide(services)),
			ResumePrint: () => sendPrinterCommand({ kind: "resume" }).pipe(Effect.provide(services)),
			StopPrint: () => sendPrinterCommand({ kind: "stop" }).pipe(Effect.provide(services)),
			SetChamberLight: ({ on }) =>
				sendPrinterCommand({ kind: "light", on }).pipe(Effect.provide(services)),
			GetPrinterCommand: () => getPrinterControl.pipe(Effect.provide(services)),
		}
	}),
)
