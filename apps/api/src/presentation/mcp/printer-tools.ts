import { Effect } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import { LivePrinterStatus } from "../../domain/models/live-printer-status"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { PrinterMonitor } from "../../domain/services/printer-monitor"

const GetPrinterStatusTool = Tool.make("GetPrinterStatus", {
	description:
		"Read what the printer is doing right now, from its latest report: state, plate, progress, minutes left, layers, start time and the queue entry being printed. updatedAt is when the last report arrived. offline means nothing is known: the printer is unreachable or has not reported yet, the listener is not set up, or this server runs over stdio, which has no listener. connected tells an open connection apart from none. A null field is one the printer has not said, and the print fields are all null while offline or idle.",
	success: LivePrinterStatus,
}).annotate(Tool.Readonly, true)

export const PrinterToolkit = Toolkit.make(GetPrinterStatusTool)

export const PrinterToolHandlersLive = PrinterToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<PrinterMonitor | QueueRepository | OrderRepository>()

		return {
			GetPrinterStatus: () =>
				getPrinterStatus().pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
