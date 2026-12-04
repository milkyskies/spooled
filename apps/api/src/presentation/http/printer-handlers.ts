import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { clearPlate, undoPlateClear } from "../../application/use-case/clear-plate"
import { getPlateClearance } from "../../application/use-case/get-plate-clearance"
import { getPlateObjects } from "../../application/use-case/get-plate-objects"
import { getPrintStart } from "../../application/use-case/get-print-start"
import { getPrinterControl } from "../../application/use-case/get-printer-control"
import { getPrinterHistory } from "../../application/use-case/get-printer-history"
import { getPrinterStatus } from "../../application/use-case/get-printer-status"
import {
	sendFeedCommand,
	sendPrinterCommand,
} from "../../application/use-case/send-printer-command"
import { skipObjects } from "../../application/use-case/skip-objects"
import { startQueuedRun } from "../../application/use-case/start-queued-run"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const PrinterHandlersLive = HttpApiBuilder.group(Api, "printer", (handlers) =>
	handlers
		.handle("getPrinterStatus", () => getPrinterStatus().pipe(Effect.mapError(httpFailure)))
		.handle("getPrinterHistory", ({ query }) =>
			getPrinterHistory(query).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getPrinterControl", () => getPrinterControl)
		.handle("pausePrint", () =>
			sendPrinterCommand({ kind: "pause" }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("resumePrint", () =>
			sendPrinterCommand({ kind: "resume" }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("stopPrint", () =>
			sendPrinterCommand({ kind: "stop" }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getPlateObjects", () => getPlateObjects.pipe(Effect.mapError(httpFailure)))
		.handle("skipObjects", ({ payload }) => skipObjects(payload).pipe(Effect.mapError(httpFailure)))
		.handle("loadSlot", ({ payload }) =>
			sendFeedCommand({ kind: "slot-load", slot: payload.slot }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("unloadSlot", ({ payload }) =>
			sendFeedCommand({ kind: "slot-unload", slot: payload.slot }).pipe(
				Effect.mapError(httpFailure),
			),
		)
		.handle("setPrintSpeed", ({ payload }) =>
			sendPrinterCommand({ kind: "speed", level: payload.level }).pipe(
				Effect.mapError(httpFailure),
			),
		)
		.handle("setPrinterTemperature", ({ payload }) =>
			sendPrinterCommand({ kind: "temperature", ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("setPrinterFan", ({ payload }) =>
			sendPrinterCommand({ kind: "fan", ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("startPrint", ({ payload }) =>
			startQueuedRun(payload.queueEntryId).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getPrintStart", () => getPrintStart)
		.handle("getPlateClearance", () => getPlateClearance.pipe(Effect.mapError(httpFailure)))
		.handle("clearPlate", () => clearPlate.pipe(Effect.mapError(httpFailure)))
		.handle("undoPlateClear", () => undoPlateClear.pipe(Effect.mapError(httpFailure))),
)
