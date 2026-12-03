import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { clearPlate, undoPlateClear } from "../../application/use-case/clear-plate"
import { getPlateClearance } from "../../application/use-case/get-plate-clearance"
import { getPrintStart } from "../../application/use-case/get-print-start"
import { getPrinterControl } from "../../application/use-case/get-printer-control"
import { getPrinterHistory } from "../../application/use-case/get-printer-history"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import { sendPrinterCommand } from "../../application/use-case/send-printer-command"
import { startQueuedRun } from "../../application/use-case/start-queued-run"
import { Api } from "./api"

export const PrinterHandlersLive = HttpApiBuilder.group(Api, "printer", (handlers) =>
	handlers
		.handle("getPrinterStatus", () =>
			getPrinterStatus().pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getPrinterHistory", ({ query }) =>
			getPrinterHistory(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getPrinterControl", () => getPrinterControl)
		.handle("pausePrint", () => sendPrinterCommand({ kind: "pause" }))
		.handle("resumePrint", () => sendPrinterCommand({ kind: "resume" }))
		.handle("stopPrint", () => sendPrinterCommand({ kind: "stop" }))
		.handle("startPrint", ({ payload }) =>
			startQueuedRun(payload.queueEntryId).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getPrintStart", () => getPrintStart)
		.handle("getPlateClearance", () =>
			getPlateClearance.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("clearPlate", () =>
			clearPlate.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("undoPlateClear", () =>
			undoPlateClear.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
