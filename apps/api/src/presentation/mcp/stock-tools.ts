import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { ListStockInput, listStock } from "../../application/use-case/list-stock"
import {
	ListStockMovementsInput,
	listStockMovements,
} from "../../application/use-case/list-stock-movements"
import {
	RecordStockMovementInput,
	recordStockMovement,
} from "../../application/use-case/record-stock-movement"
import { DefectMustRemoveStock } from "../../domain/models/defect-must-remove-stock"
import { Failure } from "../../domain/models/failure"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { ProductStock, StockMovement } from "../../domain/models/stock"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { StockRepository } from "../../domain/repositories/stock-repository"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const RecordStockMovementTool = Tool.make("RecordStockMovement", {
	description:
		"Correct the stock of a product by hand: defective items thrown away, or any other adjustment. Do not use it for prints or sales: RecordPrintJob adds printed items, RecordOrder takes sold items out, and UpdateOrder puts them back when a paid order is cancelled or refunded. Each call adds a movement.",
	parameters: RecordStockMovementInput,
	success: StockMovement,
	failure: Failure,
})

const ListStockMovementsTool = Tool.make("ListStockMovements", {
	description:
		"Read why stock changed, newest first: each movement's product, signed quantity, reason (printed, sold, returned, defect, adjust), time and the print job or order that caused it. Changing a print job's purpose adds another printed movement for it, negative when its items leave stock. Filter by product SKU or reason.",
	parameters: ListStockMovementsInput,
	success: Schema.Struct({ movements: Schema.Array(StockMovement) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const ListStockTool = Tool.make("ListStock", {
	description:
		"Read how many finished items of each product are in stock: the sum of its movements. A negative number means a print was never recorded. Pass a product SKU to read one product, or nothing to read all of them.",
	parameters: ListStockInput,
	success: Schema.Struct({ stock: Schema.Array(ProductStock) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const StockToolkit = Toolkit.make(
	RecordStockMovementTool,
	ListStockMovementsTool,
	ListStockTool,
)

export const StockToolHandlersLive = StockToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | ProductRepository | StockRepository | IdGenerator
		>()

		return {
			RecordStockMovement: (input) => recordStockMovement(input).pipe(answerTool(services)),
			ListStockMovements: (input) =>
				listStockMovements(input).pipe(
					Effect.map((movements) => ({ movements })),
					answerTool(services),
				),
			ListStock: (input) =>
				listStock(input).pipe(
					Effect.map((stock) => ({ stock })),
					answerTool(services),
				),
		}
	}),
)
