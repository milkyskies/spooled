import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getPrinterHistory } from "../../application/use-case/get-printer-history"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import { Api } from "./api"

export const PrinterHandlersLive = HttpApiBuilder.group(Api, "printer", (handlers) =>
	handlers
		.handle("getPrinterStatus", () =>
			getPrinterStatus().pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getPrinterHistory", ({ query }) =>
			getPrinterHistory(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
