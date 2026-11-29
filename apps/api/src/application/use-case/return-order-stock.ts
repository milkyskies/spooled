import { DateTime, Effect, Option } from "effect"
import type { OrderId } from "../../domain/models/order"
import { StockMovementId } from "../../domain/models/stock"
import type { DbError } from "../../domain/repositories/db-error"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { IdGenerator } from "../../domain/services/id-generator"

// Puts back exactly what the order took out, once. The caller locks the order row, so two calls cannot both find nothing returned.
export const returnOrderStock = (
	orderId: OrderId,
): Effect.Effect<void, DbError, StockRepository | IdGenerator> =>
	Effect.gen(function* () {
		const stock = yield* StockRepository
		const ids = yield* IdGenerator
		const movements = yield* stock.findMovements({ orderId })

		if (movements.some((movement) => movement.reason === "returned")) return

		const at = DateTime.toDateUtc(yield* DateTime.now)
		const returned = yield* Effect.forEach(
			movements.filter((movement) => movement.reason === "sold"),
			(sold) =>
				ids.nextId().pipe(
					Effect.map((id) => ({
						id: StockMovementId.make(id),
						productId: sold.productId,
						quantity: -sold.quantity,
						reason: "returned" as const,
						printJobId: Option.none(),
						orderId: Option.some(orderId),
						at,
						notes: Option.none(),
					})),
				),
		)

		yield* stock.insert(returned)
	}).pipe(Effect.withSpan("returnOrderStock", { attributes: { "order.id": orderId } }))
