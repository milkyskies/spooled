import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { adjustSpool } from "../../application/use-case/adjust-spool"
import {
	correctSpoolPurchase,
	previewSpoolPurchase,
} from "../../application/use-case/correct-spool-purchase"
import { listSpools } from "../../application/use-case/list-spools"
import { recordSpoolPurchase } from "../../application/use-case/record-spool-purchase"
import { Api } from "./api"

export const SpoolsHandlersLive = HttpApiBuilder.group(Api, "spools", (handlers) =>
	handlers
		.handle("listSpools", ({ query }) =>
			listSpools(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("recordSpoolPurchase", ({ payload }) =>
			recordSpoolPurchase(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("adjustSpool", ({ params, payload }) =>
			adjustSpool({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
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
