import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { adjustSpool } from "../../application/use-case/adjust-spool"
import { confirmSpoolImport } from "../../application/use-case/confirm-spool-import"
import {
	correctSpoolPurchase,
	previewSpoolPurchase,
} from "../../application/use-case/correct-spool-purchase"
import { exportSpools } from "../../application/use-case/export-spools"
import { getColourNames } from "../../application/use-case/get-colour-names"
import { getReorderForecast } from "../../application/use-case/get-reorder-forecast"
import { listSpoolChanges } from "../../application/use-case/list-spool-changes"
import { listSpools } from "../../application/use-case/list-spools"
import { previewSpoolImport } from "../../application/use-case/preview-spool-import"
import { recordSpoolPurchase } from "../../application/use-case/record-spool-purchase"
import { updateReorderSettings } from "../../application/use-case/update-reorder-settings"
import { Api } from "./api"

export const SpoolsHandlersLive = HttpApiBuilder.group(Api, "spools", (handlers) =>
	handlers
		.handle("listSpools", ({ query }) =>
			listSpools(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getColourNames", () =>
			getColourNames.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getReorderForecast", () =>
			getReorderForecast.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateReorderSettings", ({ payload }) =>
			updateReorderSettings(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("recordSpoolPurchase", ({ payload }) =>
			recordSpoolPurchase(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("exportSpools", () => exportSpools.pipe(Effect.orDie))
		.handle("previewSpoolImport", ({ payload }) =>
			previewSpoolImport(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("confirmSpoolImport", ({ payload }) =>
			confirmSpoolImport(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("adjustSpool", ({ params, payload }) =>
			adjustSpool({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("listSpoolChanges", ({ params }) =>
			listSpoolChanges(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("correctSpoolPurchase", ({ params, payload }) =>
			correctSpoolPurchase({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("previewSpoolPurchase", ({ params, payload }) =>
			previewSpoolPurchase({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
