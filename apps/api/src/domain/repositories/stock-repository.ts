import { Context, type Effect } from "effect"
import type { OrderId } from "../models/order"
import type { PrintJobId } from "../models/print-job-id"
import type { ProductId } from "../models/product"
import type { ProductStock, StockMovement, StockReason } from "../models/stock"
import type { DbError } from "./db-error"

export type NewStockMovement = Pick<
	StockMovement,
	"id" | "productId" | "quantity" | "reason" | "printJobId" | "orderId" | "at" | "notes"
>

export type StockMovementFilter = {
	readonly productId?: ProductId
	readonly orderId?: OrderId
	readonly printJobId?: PrintJobId
	readonly reason?: StockReason
}

export class StockRepository extends Context.Service<
	StockRepository,
	{
		// Newest first.
		readonly findMovements: (
			filter: StockMovementFilter,
		) => Effect.Effect<ReadonlyArray<StockMovement>, DbError>
		// Every product, including those with no movements.
		readonly findStock: (filter: {
			readonly productId?: ProductId
		}) => Effect.Effect<ReadonlyArray<ProductStock>, DbError>
		readonly insert: (movements: ReadonlyArray<NewStockMovement>) => Effect.Effect<void, DbError>
	}
>()("StockRepository") {}
