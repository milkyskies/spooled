import { DateTime, Effect, Option, Schema } from "effect"
import { DefectMustRemoveStock } from "../../domain/models/defect-must-remove-stock"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import {
	ManualStockReason,
	MovementQuantity,
	StockMovement,
	StockMovementId,
} from "../../domain/models/stock"
import { Moment, Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { getProductBySku } from "./get-product-by-sku"

export const RecordStockMovementInput = Schema.Struct({
	productSku: Sku,
	quantity: MovementQuantity.annotate({
		description: "Items added to stock, or a negative number for items taken out. Never 0.",
	}),
	reason: ManualStockReason.annotate({
		description:
			"defect for broken or rejected items, which needs a negative quantity. adjust for any other correction, such as a count of the shelf or a gift.",
	}),
	at: Schema.OptionFromOptionalNullOr(Moment),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
})
export type RecordStockMovementInput = typeof RecordStockMovementInput.Type

export const recordStockMovement = (
	input: RecordStockMovementInput,
): Effect.Effect<
	StockMovement,
	DbError | ProductNotFound | DefectMustRemoveStock,
	ProductRepository | StockRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const stock = yield* StockRepository
		const ids = yield* IdGenerator

		if (input.reason === "defect" && input.quantity > 0) {
			return yield* new DefectMustRemoveStock({ quantity: input.quantity })
		}

		const product = yield* getProductBySku(input.productSku)
		const now = DateTime.toDateUtc(yield* DateTime.now)
		const movement = {
			id: StockMovementId.make(yield* ids.nextId()),
			productId: product.id,
			quantity: input.quantity,
			reason: input.reason,
			printJobId: Option.none(),
			orderId: Option.none(),
			at: Option.getOrElse(input.at, () => now),
			notes: input.notes,
		}

		yield* stock.insert([movement])

		return new StockMovement({
			...movement,
			productSku: product.sku,
			createdAt: now,
			updatedAt: now,
		})
	}).pipe(
		Effect.withSpan("recordStockMovement", { attributes: { "product.sku": input.productSku } }),
	)
