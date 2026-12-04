import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { assignSpool } from "../../application/use-case/assign-spool"
import { getSlotMismatches } from "../../application/use-case/get-slot-mismatches"
import { listSlots } from "../../application/use-case/list-slots"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const PrinterSlotsHandlersLive = HttpApiBuilder.group(Api, "printerSlots", (handlers) =>
	handlers
		.handle("listSlots", () => listSlots().pipe(Effect.mapError(httpFailure)))
		.handle("getSlotMismatches", () => getSlotMismatches.pipe(Effect.mapError(httpFailure)))
		.handle("loadSpool", ({ params, payload }) =>
			assignSpool({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		),
)
