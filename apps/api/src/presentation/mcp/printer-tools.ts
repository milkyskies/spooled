import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getPlateClearance } from "../../application/use-case/get-plate-clearance"
import { getPlateObjects } from "../../application/use-case/get-plate-objects"
import { getPrintStart } from "../../application/use-case/get-print-start"
import { getPrinterControl } from "../../application/use-case/get-printer-control"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import type { ReadinessServices } from "../../application/use-case/readiness-services"
import {
	sendFeedCommand,
	sendPrinterCommand,
} from "../../application/use-case/send-printer-command"
import { SkipObjectsInput, skipObjects } from "../../application/use-case/skip-objects"
import { startQueuedRun } from "../../application/use-case/start-queued-run"
import { Failure } from "../../domain/models/failure"
import { LivePrinterStatus } from "../../domain/models/live-printer-status"
import { PlateClearance } from "../../domain/models/plate-clearance"
import { PlateObjects } from "../../domain/models/plate-objects"
import { PrintStart } from "../../domain/models/print-start"
import { PrinterCommand, PrinterControlStatus } from "../../domain/models/printer-command"
import {
	FanName,
	FanPercent,
	HeaterName,
	SpeedLevel,
	TargetC,
} from "../../domain/models/printer-setting"
import { QueueEntryId } from "../../domain/models/queue-entry"
import { StudioSlot } from "../../domain/models/studio-slot"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { FileLinks } from "../../domain/services/file-links"
import type { IdGenerator } from "../../domain/services/id-generator"
import type { PrintStarts } from "../../domain/services/print-starts"
import type { PrinterCommands } from "../../domain/services/printer-commands"
import type { PrinterControl } from "../../domain/services/printer-control"
import type { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import type { PrinterMonitor } from "../../domain/services/printer-monitor"
import { answerTool } from "./tool-failure"

const GetPrinterStatusTool = Tool.make("GetPrinterStatus", {
	description:
		"Read what the printer is doing right now, from its latest report: state, plate, progress, minutes left, layers, start time and the queue entry being printed, feeds, the slot each nozzle is loaded from, slotLines, which warn when a slot holds fewer grams than the plate needs, and faults, the errors the printer lists now with their code as its screen shows it and Bambu's sentence (text is null when Bambu's table has none). updatedAt is when the last report arrived. offline means nothing is known: the printer is unreachable or has not reported yet, the listener is not set up, or this server runs over stdio, which has no listener. connected tells an open connection apart from none. A null field is one the printer has not said, and the print fields are all null while offline or idle.",
	success: LivePrinterStatus,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const commandResult =
	"Commands go through Bambu Studio on the owner's Mac. The result is the command, pending until a printer report shows the effect. Read GetPrinterCommand a few seconds later: confirmed means the printer's report shows it, and failed carries error: { kind, message, retry, fix, detail }. Send it again only when retry is safe; after-fix means do what fix says first, and never means do not repeat it. A command no report confirms fails after 20 seconds with kind NotConfirmed and \"Studio didn't get the command through\". One command waits at a time. ListFailures shows every failure kept."

const PausePrintTool = Tool.make("PausePrint", {
	description: `Pause the running print. Refused unless the printer reports a print running. ${commandResult}`,
	success: PrinterCommand,
	failure: Failure,
})

const ResumePrintTool = Tool.make("ResumePrint", {
	description: `Resume a paused print. The head moves at once with a hot nozzle, so only resume when the owner has said the printer is clear. Refused unless the printer reports a paused print. ${commandResult}`,
	success: PrinterCommand,
	failure: Failure,
})

const StopPrintTool = Tool.make("StopPrint", {
	description: `Stop and cancel the print. It cannot be undone, so only stop when the owner has asked for it. Refused unless a print is running or paused. ${commandResult}`,
	success: PrinterCommand,
	failure: Failure,
}).annotate(Tool.Destructive, true)

const feedResult =
	"The command goes through Bambu Studio on the owner's Mac, which selects the slot on its Device tab and presses the button. Studio picks the nozzle: the one the slot's AMS is connected to. The result is the command, pending until a printer report shows the effect, which takes minutes because the nozzle heats first. Read GetPrinterCommand every few seconds: confirmed means a report shows the change in feeds of GetPrinterStatus, and failed carries error: { kind, message, retry, fix, detail }: kind PrinterRefused when Studio greys the button out or the printer raises a fault while it works, and kind NotConfirmed with retry never when no report shows the change within 5 minutes, because the printer may still be working. One command waits at a time."

const LoadSlotTool = Tool.make("LoadSlot", {
	description: `Load the filament of one slot into its nozzle: A1 to A4 for the AMS, Ext for the external holder Studio shows. The printer heats the nozzle, so only load when the owner asked for it in this conversation. Refused while a print runs or is paused, and when the printer reports the slot already loaded. ${feedResult}`,
	parameters: Schema.Struct({ slot: StudioSlot }),
	success: PrinterCommand,
	failure: Failure,
})

const UnloadSlotTool = Tool.make("UnloadSlot", {
	description: `Unload the filament of one slot from the nozzle it feeds, back into the AMS or out of the external holder. The printer heats the nozzle and cuts the filament, so only unload when the owner asked for it in this conversation. Refused while a print runs or is paused, when the printer has not reported which slot is loaded, and when the slot is not loaded. ${feedResult}`,
	parameters: Schema.Struct({ slot: StudioSlot }),
	success: PrinterCommand,
	failure: Failure,
})

// The picture is a data: URL for the phone, too large to be worth an assistant's context.
const PlateObjectList = Schema.Struct({
	plate: PlateObjects.fields.plate,
	plateNumber: PlateObjects.fields.plateNumber,
	objects: PlateObjects.fields.objects,
})

const GetPlateObjectsTool = Tool.make("GetPlateObjects", {
	description:
		"Read the objects of the plate printing now, from spooled's own copy of its sliced file: each object's id, its name, and whether the printer reports it skipped. Copies of one part share a name, so tell them apart by id and order. Fails with PlateObjectsUnavailable when no print runs or spooled holds no copy of the plate's file from before the print started, which is usual for a print sent from Studio by hand.",
	success: PlateObjectList,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const SkipObjectsTool = Tool.make("SkipObjects", {
	description:
		"Skip objects of the running print, by the ids GetPlateObjects gives, so the printer stops printing them and finishes the rest. A skip cannot be undone, so only skip when the owner has asked for it and named the objects. Refused when no print runs, an id is not on the plate, the printer already skipped every one, or no object would be left, which is a stop. The skip goes through Bambu Studio on the owner's Mac. The result is the command, pending until a printer report lists every asked object as skipped. Read GetPrinterCommand a few seconds later: confirmed means the printer's report shows the skip, and failed carries error: { kind, message, retry, fix, detail }. Send it again only when retry is safe. A skip no report confirms fails after 2 minutes with kind NotConfirmed, because Studio first downloads the plate's files from the printer. One command waits at a time.",
	parameters: SkipObjectsInput,
	success: PrinterCommand,
	failure: Failure,
}).annotate(Tool.Destructive, true)

const SetPrintSpeedTool = Tool.make("SetPrintSpeed", {
	description: `Set the speed mode of the running print: silent, standard, sport or ludicrous. Sport and ludicrous raise the flow, so check the filament's flow limit with the owner first, and the finish time moves with the speed. Refused unless a print is running or paused, or when the print already runs at that level. ${commandResult}`,
	parameters: Schema.Struct({ level: SpeedLevel }),
	success: PrinterCommand,
	failure: Failure,
})

const SetPrinterTemperatureTool = Tool.make("SetPrinterTemperature", {
	description: `Set a heater's target: left-nozzle, right-nozzle, bed or chamber, in whole °C, with 0 to turn it off. The heater stays at the target until it is changed again, so turn it off when the owner is done. Refused while a print runs or is paused, above the printer's limit (300 °C for a nozzle, 120 for the bed, 65 for the chamber), and above the safe maximum of the filament in that nozzle when spooled knows the spool. ${commandResult}`,
	parameters: Schema.Struct({ heater: HeaterName, targetC: TargetC }),
	success: PrinterCommand,
	failure: Failure,
})

const SetPrinterFanTool = Tool.make("SetPrinterFan", {
	description: `Set a fan's speed in steps of ten percent: part, left-aux, right-aux or exhaust. During a print the print's own instructions may set the fan again at the next layer. Refused for a fan the printer does not list in GetPrinterStatus. A report within 7 percent of the asked speed confirms it, because the printer rounds to its own fan levels. ${commandResult}`,
	parameters: Schema.Struct({ fan: FanName, percent: FanPercent }),
	success: PrinterCommand,
	failure: Failure,
})

const StartPrintTool = Tool.make("StartPrint", {
	description:
		'Start a queued run on the printer through Bambu Studio, by its queue entry id from ListQueue. The plate must be cleared first: while GetPlateClearance does not say cleared, the start is refused with "The plate is not cleared", and only the owner clears the plate, by a tap on the printer card, so ask the owner to clear it rather than retrying. The printer heats and moves, so only start when the owner asked for this run. Also refused when the printer is busy or not reporting, the run is not queued, spooled has no sliced file for its plate, a slot cannot feed the plate, or another start is in progress. Studio opens the file and its Send dialog, and spooled compares the dialog\'s slots with the slots it expects by material and colour: any difference closes the dialog and fails the start with each mismatch. The result is the start, preparing at first. Read GetPrintStart every few seconds: started means a printer report shows the run\'s plate running, and failed carries error: { kind, message, retry, fix, detail }, such as kind NotConfirmed with "The printer did not start" when no report shows it within 60 seconds of Send. Start again only when retry is safe.',
	parameters: Schema.Struct({ queueEntryId: QueueEntryId }),
	success: PrintStart,
	failure: Failure,
})

const GetPrintStartTool = Tool.make("GetPrintStart", {
	description:
		"Read the latest print start since the server started: preparing, starting, started, or failed with error: { kind, message, retry, fix, detail } and, when Studio's slots differed from spooled's, each mismatch. Null when no start was asked for.",
	success: Schema.OptionFromNullOr(PrintStart),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetPlateClearanceTool = Tool.make("GetPlateClearance", {
	description:
		"Read whether the build plate is cleared of the last print's parts: cleared, not_cleared after a print ended, unknown when spooled did not see the last end, or in_use while a print is on it, with who cleared it and when. A print starts only while it is cleared. Assistants cannot clear it: only the owner can, by a tap on the printer card.",
	success: PlateClearance,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetPrinterCommandTool = Tool.make("GetPrinterCommand", {
	description:
		"Read whether printer control is set up and the latest command sent since the server started, with its kind (pause, resume, stop, slot-load or slot-unload), its slot for a load or unload, and its state: pending, confirmed or failed with error: { kind, message, retry, fix, detail }.",
	success: PrinterControlStatus,
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const PrinterToolkit = Toolkit.make(
	GetPrinterStatusTool,
	PausePrintTool,
	ResumePrintTool,
	StopPrintTool,
	GetPlateObjectsTool,
	SkipObjectsTool,
	LoadSlotTool,
	UnloadSlotTool,
	SetPrintSpeedTool,
	SetPrinterTemperatureTool,
	SetPrinterFanTool,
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
			GetPrinterStatus: () => getPrinterStatus().pipe(answerTool(services)),
			PausePrint: () => sendPrinterCommand({ kind: "pause" }).pipe(answerTool(services)),
			ResumePrint: () => sendPrinterCommand({ kind: "resume" }).pipe(answerTool(services)),
			StopPrint: () => sendPrinterCommand({ kind: "stop" }).pipe(answerTool(services)),
			GetPlateObjects: () =>
				getPlateObjects.pipe(
					Effect.map(({ plate, plateNumber, objects }) => ({ plate, plateNumber, objects })),
					answerTool(services),
				),
			SkipObjects: (input) => skipObjects(input).pipe(answerTool(services)),
			LoadSlot: ({ slot }) =>
				sendFeedCommand({ kind: "slot-load", slot }).pipe(answerTool(services)),
			UnloadSlot: ({ slot }) =>
				sendFeedCommand({ kind: "slot-unload", slot }).pipe(answerTool(services)),
			SetPrintSpeed: ({ level }) =>
				sendPrinterCommand({ kind: "speed", level }).pipe(answerTool(services)),
			SetPrinterTemperature: ({ heater, targetC }) =>
				sendPrinterCommand({ kind: "temperature", heater, targetC }).pipe(answerTool(services)),
			SetPrinterFan: ({ fan, percent }) =>
				sendPrinterCommand({ kind: "fan", fan, percent }).pipe(answerTool(services)),
			GetPrinterCommand: () => getPrinterControl.pipe(answerTool(services)),
			StartPrint: ({ queueEntryId }) => startQueuedRun(queueEntryId).pipe(answerTool(services)),
			GetPrintStart: () => getPrintStart.pipe(answerTool(services)),
			GetPlateClearance: () => getPlateClearance.pipe(answerTool(services)),
		}
	}),
)
