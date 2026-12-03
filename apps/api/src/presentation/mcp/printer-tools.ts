import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getPlateClearance } from "../../application/use-case/get-plate-clearance"
import { getPrintStart } from "../../application/use-case/get-print-start"
import { getPrinterControl } from "../../application/use-case/get-printer-control"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import type { ReadinessServices } from "../../application/use-case/readiness-services"
import { sendPrinterCommand } from "../../application/use-case/send-printer-command"
import { startQueuedRun } from "../../application/use-case/start-queued-run"
import { LivePrinterStatus } from "../../domain/models/live-printer-status"
import { PlateClearance } from "../../domain/models/plate-clearance"
import { PrintStart, PrintStartRefused } from "../../domain/models/print-start"
import {
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	PrinterControlStatus,
} from "../../domain/models/printer-command"
import { QueueEntryId } from "../../domain/models/queue-entry"
import { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { DriverFailureLog } from "../../domain/services/driver-failure-log"
import type { FileLinks } from "../../domain/services/file-links"
import type { IdGenerator } from "../../domain/services/id-generator"
import type { PrintStarts } from "../../domain/services/print-starts"
import type { PrinterCommands } from "../../domain/services/printer-commands"
import type { PrinterControl } from "../../domain/services/printer-control"
import type { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import type { PrinterMonitor } from "../../domain/services/printer-monitor"

const GetPrinterStatusTool = Tool.make("GetPrinterStatus", {
	description:
		"Read what the printer is doing right now, from its latest report: state, plate, progress, minutes left, layers, start time and the queue entry being printed, slotLines, which warn when a slot holds fewer grams than the plate needs, and faults, the errors the printer lists now with their code as its screen shows it and Bambu's sentence (text is null when Bambu's table has none). updatedAt is when the last report arrived. offline means nothing is known: the printer is unreachable or has not reported yet, the listener is not set up, or this server runs over stdio, which has no listener. connected tells an open connection apart from none. A null field is one the printer has not said, and the print fields are all null while offline or idle.",
	success: LivePrinterStatus,
}).annotate(Tool.Readonly, true)

const commandFailures = Schema.Union([
	PrinterControlNotSetUp,
	PrinterCommandWaiting,
	PrinterCommandNotAllowed,
])

const commandResult =
	"Commands go through Bambu Studio on the owner's Mac. The result is the command, pending until a printer report shows the effect. Read GetPrinterCommand a few seconds later: confirmed means the printer's report shows it, and failed carries error: { kind, message, retry, fix, detail }. Send it again only when retry is safe; after-fix means do what fix says first, and never means do not repeat it. A command no report confirms fails after 20 seconds with kind NotConfirmed and \"Studio didn't get the command through\". One command waits at a time. ListDriverFailures shows every failure kept."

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

const StartPrintTool = Tool.make("StartPrint", {
	description:
		'Start a queued run on the printer through Bambu Studio, by its queue entry id from ListQueue. The plate must be cleared first: while GetPlateClearance does not say cleared, the start is refused with "The plate is not cleared", and only the owner clears the plate, by a tap on the printer card, so ask the owner to clear it rather than retrying. The printer heats and moves, so only start when the owner asked for this run. Also refused when the printer is busy or not reporting, the run is not queued, spooled has no sliced file for its plate, a slot cannot feed the plate, or another start is in progress. Studio opens the file and its Send dialog, and spooled compares the dialog\'s slots with the slots it expects by material and colour: any difference closes the dialog and fails the start with each mismatch. The result is the start, preparing at first. Read GetPrintStart every few seconds: started means a printer report shows the run\'s plate running, and failed carries error: { kind, message, retry, fix, detail }, such as kind NotConfirmed with "The printer did not start" when no report shows it within 60 seconds of Send. Start again only when retry is safe.',
	parameters: Schema.Struct({ queueEntryId: QueueEntryId }),
	success: PrintStart,
	failure: Schema.Union([PrinterControlNotSetUp, PrintStartRefused, QueueEntryNotFound]),
})

const GetPrintStartTool = Tool.make("GetPrintStart", {
	description:
		"Read the latest print start since the server started: preparing, starting, started, or failed with error: { kind, message, retry, fix, detail } and, when Studio's slots differed from spooled's, each mismatch. Null when no start was asked for.",
	success: Schema.OptionFromNullOr(PrintStart),
}).annotate(Tool.Readonly, true)

const GetPlateClearanceTool = Tool.make("GetPlateClearance", {
	description:
		"Read whether the build plate is cleared of the last print's parts: cleared, not_cleared after a print ended, unknown when spooled did not see the last end, or in_use while a print is on it, with who cleared it and when. A print starts only while it is cleared. Assistants cannot clear it: only the owner can, by a tap on the printer card.",
	success: PlateClearance,
}).annotate(Tool.Readonly, true)

const GetPrinterCommandTool = Tool.make("GetPrinterCommand", {
	description:
		"Read whether printer control is set up and the latest command sent since the server started, with its state: pending, confirmed or failed with error: { kind, message, retry, fix, detail }.",
	success: PrinterControlStatus,
}).annotate(Tool.Readonly, true)

export const PrinterToolkit = Toolkit.make(
	GetPrinterStatusTool,
	PausePrintTool,
	ResumePrintTool,
	StopPrintTool,
	GetPrinterCommandTool,
	StartPrintTool,
	GetPrintStartTool,
	GetPlateClearanceTool,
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
			| DriverFailureLog
			| PrinterCommands
			| IdGenerator
			| PrintStarts
			| FileLinks
			| PlateClearanceRepository
			| PlateRepository
			| SlicedFileRepository
			| ReadinessServices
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
			GetPrinterCommand: () => getPrinterControl.pipe(Effect.provide(services)),
			StartPrint: ({ queueEntryId }) =>
				startQueuedRun(queueEntryId).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			GetPrintStart: () => getPrintStart.pipe(Effect.provide(services)),
			GetPlateClearance: () =>
				getPlateClearance.pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
