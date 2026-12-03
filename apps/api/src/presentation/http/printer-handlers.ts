import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getPrinterControl } from "../../application/use-case/get-printer-control"
import { getPrinterHistory } from "../../application/use-case/get-printer-history"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import { sendPrinterCommand } from "../../application/use-case/send-printer-command"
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
		.handle("setChamberLight", ({ payload }) =>
			sendPrinterCommand({ kind: "light", on: payload.on }),
		),
)
