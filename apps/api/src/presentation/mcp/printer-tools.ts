import { Effect } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import { LivePrinterStatus } from "../../domain/models/live-printer-status"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import type { PrinterMonitor } from "../../domain/services/printer-monitor"

const GetPrinterStatusTool = Tool.make("GetPrinterStatus", {
	description:
		"Read what the printer is doing right now, from its latest report: state, plate, progress, minutes left, layers, start time and the queue entry being printed, slotLines, which warn when a slot holds fewer grams than the plate needs, and faults, the errors the printer lists now with their code as its screen shows it and Bambu's sentence (text is null when Bambu's table has none). updatedAt is when the last report arrived. offline means nothing is known: the printer is unreachable or has not reported yet, the listener is not set up, or this server runs over stdio, which has no listener. connected tells an open connection apart from none. A null field is one the printer has not said, and the print fields are all null while offline or idle.",
	success: LivePrinterStatus,
}).annotate(Tool.Readonly, true)

export const PrinterToolkit = Toolkit.make(GetPrinterStatusTool)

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
		>()

		return {
			GetPrinterStatus: () =>
				getPrinterStatus().pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
