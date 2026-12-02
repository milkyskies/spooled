import { Effect, Option, Schema } from "effect"
import { OrderId } from "../../domain/models/order"
import { PlateId } from "../../domain/models/plate-id"
import { Quantity } from "../../domain/models/print-job"
import { CalendarDate, Name, Sku, Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { StockRepository } from "../../domain/repositories/stock-repository"
import { shipByOf } from "../../domain/services/ship-by"
import { readQueuePlan } from "./plan-queue"

export const OwedRun = Schema.Struct({
	plateId: PlateId,
	plateName: Name,
	designSlug: Slug,
	orderId: Schema.OptionFromNullOr(OrderId).annotate({
		description: "The paid order the run is for, or null for a run that restocks the shelf.",
	}),
	dueOn: Schema.OptionFromNullOr(CalendarDate).annotate({
		description:
			"The day the order must ship. Null for a run with no order or an order with no date.",
	}),
})
export type OwedRun = typeof OwedRun.Type

export const OwedPrints = Schema.Struct({
	runs: Schema.Array(OwedRun).annotate({
		description:
			"One row for each run that PlanQueue would add now, orders first and the soonest due first. A product made from several plates, or from alternative plates, is counted by the planner's rules.",
	}),
	unplanned: Schema.Array(Schema.Struct({ productSku: Sku, short: Quantity })).annotate({
		description: "Short products that no plate makes, so nothing could be queued for them.",
	}),
})
export type OwedPrints = typeof OwedPrints.Type

// What PlanQueue would add, without adding it. Runs already queued are not owed again.
export const listOwedPrints = (): Effect.Effect<
	OwedPrints,
	DbError,
	| QueueRepository
	| ProductRepository
	| StockRepository
	| PlateRepository
	| OrderRepository
	| PrintJobRepository
> =>
	Effect.gen(function* () {
		const { plan, orders } = yield* readQueuePlan
		const dueDates = new Map(orders.map((order) => [order.id, shipByOf(order)]))

		return {
			runs: plan.runs.map(({ plate, orderId }) => ({
				plateId: plate.id,
				plateName: plate.name,
				designSlug: plate.designSlug,
				orderId,
				dueOn: Option.flatMap(orderId, (id) => dueDates.get(id) ?? Option.none()),
			})),
			unplanned: plan.unplanned,
		}
	}).pipe(Effect.withSpan("listOwedPrints"))
