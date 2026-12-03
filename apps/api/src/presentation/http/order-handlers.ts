import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { listOrders } from "../../application/use-case/list-orders"
import { recordOrder } from "../../application/use-case/record-order"
import { recordShipment } from "../../application/use-case/record-shipment"
import { updateOrder } from "../../application/use-case/update-order"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const OrdersHandlersLive = HttpApiBuilder.group(Api, "orders", (handlers) =>
	handlers
		.handle("listOrders", ({ query }) => listOrders(query).pipe(Effect.mapError(httpFailure)))
		.handle("recordOrder", ({ payload }) => recordOrder(payload).pipe(Effect.mapError(httpFailure)))
		.handle("updateOrder", ({ params, payload }) =>
			updateOrder({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("recordShipment", ({ params, payload }) =>
			recordShipment({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		),
)
