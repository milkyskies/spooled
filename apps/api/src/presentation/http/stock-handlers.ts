import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { listStock } from "../../application/use-case/list-stock"
import { listStockMovements } from "../../application/use-case/list-stock-movements"
import { recordStockMovement } from "../../application/use-case/record-stock-movement"
import { Api } from "./api"

export const StockHandlersLive = HttpApiBuilder.group(Api, "stock", (handlers) =>
	handlers
		.handle("listStock", ({ query }) =>
			listStock(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("listStockMovements", ({ query }) =>
			listStockMovements(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("recordStockMovement", ({ payload }) =>
			recordStockMovement(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
