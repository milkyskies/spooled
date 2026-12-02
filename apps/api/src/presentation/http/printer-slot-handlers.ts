import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getSlotMismatches } from "../../application/use-case/get-slot-mismatches"
import { listSlots } from "../../application/use-case/list-slots"
import { loadSpool } from "../../application/use-case/load-spool"
import { Api } from "./api"

export const PrinterSlotsHandlersLive = HttpApiBuilder.group(Api, "printerSlots", (handlers) =>
	handlers
		.handle("listSlots", () =>
			listSlots().pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getSlotMismatches", () =>
			getSlotMismatches.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("loadSpool", ({ params, payload }) =>
			loadSpool({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
