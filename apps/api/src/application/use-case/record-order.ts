import { Effect, Option, Schema } from "effect"
import { FeeRuleNotFound } from "../../domain/models/fee-rule-not-found"
import { ListingId } from "../../domain/models/listing"
import { ListingMismatch } from "../../domain/models/listing-mismatch"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { type OrderDetail, OrderId, PlatformOrderId } from "../../domain/models/order"
import { type Platform, PlatformKey } from "../../domain/models/platform"
import { Quantity } from "../../domain/models/print-job"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { StockMovementId } from "../../domain/models/stock"
import { CalendarDate, Moment, Sku, Yen } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { japanDate } from "../../domain/services/japan-date"
import { feeRuleOn, feeYen } from "../../domain/services/platform-fee"
import { getListing } from "./get-listing"
import { getPlatformByKey } from "./get-platform-by-key"
import { getProductBySku } from "./get-product-by-sku"
import { priceOrder } from "./price-orders"

const OrderLine = Schema.Struct({
	productSku: Sku.annotate({ description: "The SKU of the sold product, from the catalogue." }),
	quantity: Quantity.annotate({ description: "How many of this product the buyer ordered." }),
	unitPriceYen: Yen.annotate({ description: "The price of one item in yen." }),
	listingId: Schema.OptionFromOptionalNullOr(
		ListingId.annotate({ description: "The listing the item sold through, from ListListings." }),
	),
})
type OrderLine = typeof OrderLine.Type

export const RecordOrderInput = Schema.Struct({
	platform: PlatformKey,
	platformOrderId: PlatformOrderId.annotate({
		description:
			"The platform's own order number. Sending a stored one again returns the stored order and changes nothing.",
	}),
	orderedAt: Moment,
	items: Schema.Array(OrderLine)
		.annotate({ description: "The products ordered, each SKU once." })
		.check(
			Schema.isMinLength(1),
			Schema.makeFilter(
				(lines: ReadonlyArray<OrderLine>) =>
					new Set(lines.map((line) => line.productSku)).size === lines.length,
				{ expected: "each product SKU listed once" },
			),
		),
	itemsTotalYen: Schema.OptionFromOptionalNullOr(
		Yen.annotate({
			description:
				"What the buyer paid for the items in yen. Defaults to the sum of quantity times unit price, so pass it when a discount changed the total.",
		}),
	),
	shippingChargedYen: Schema.OptionFromOptionalNullOr(
		Yen.annotate({ description: "Shipping the buyer paid in yen. Defaults to 0." }),
	),
	shipBy: Schema.OptionFromOptionalNullOr(
		CalendarDate.annotate({
			description:
				"The day the order must ship, from the order email. When omitted, it is the order date plus the shipping days of the listings sold through.",
		}),
	),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
})
export type RecordOrderInput = typeof RecordOrderInput.Type

const resolveLine = (platform: Platform, line: OrderLine) =>
	Effect.gen(function* () {
		const product = yield* getProductBySku(line.productSku)
		const listing = yield* Option.match(line.listingId, {
			onNone: () => Effect.succeedNone,
			onSome: (id) => getListing(id).pipe(Effect.map(Option.some)),
		})
		const sellsElsewhere = Option.exists(
			listing,
			(found) => found.productId !== product.id || found.platformId !== platform.id,
		)

		if (Option.isSome(line.listingId) && sellsElsewhere) {
			return yield* new ListingMismatch({
				listingId: line.listingId.value,
				sku: line.productSku,
				platform: platform.key,
			})
		}

		return {
			productId: product.id,
			listingId: line.listingId,
			quantity: line.quantity,
			unitPriceYen: line.unitPriceYen,
		}
	})

const ruleFee = (
	platform: Platform,
	orderedAt: Date,
	totals: { readonly itemsTotalYen: Yen; readonly shippingChargedYen: Yen },
) =>
	Effect.gen(function* () {
		const platforms = yield* PlatformRepository
		const orderedOn = japanDate(orderedAt)
		const rule = feeRuleOn(yield* platforms.findFees(platform.id), orderedOn)

		if (Option.isNone(rule)) {
			return yield* new FeeRuleNotFound({ platform: platform.key, orderedOn })
		}

		return feeYen(rule.value, totals)
	})

// Runs inside one transaction, so the order, its items and the stock they take commit together or not at all.
const storeOrder = (input: RecordOrderInput) =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const stock = yield* StockRepository
		const ids = yield* IdGenerator
		const platform = yield* getPlatformByKey(input.platform)
		const alreadyStored = yield* orders.findByPlatformOrderId(platform.id, input.platformOrderId)

		if (Option.isSome(alreadyStored)) return alreadyStored.value

		const items = yield* Effect.forEach(input.items, (line) => resolveLine(platform, line))
		const totals = {
			itemsTotalYen: Option.getOrElse(input.itemsTotalYen, () =>
				Yen.make(items.reduce((sum, item) => sum + item.quantity * item.unitPriceYen, 0)),
			),
			shippingChargedYen: Option.getOrElse(input.shippingChargedYen, () => Yen.make(0)),
		}
		const fee = yield* ruleFee(platform, input.orderedAt, totals)
		const id = OrderId.make(yield* ids.nextId())

		// A refused insert means the same order was stored a moment ago, so the read below returns that one.
		const inserted = yield* orders.insert(
			{
				id,
				platformId: platform.id,
				platformOrderId: input.platformOrderId,
				orderedAt: input.orderedAt,
				status: "paid",
				...totals,
				feeYen: fee,
				feeSource: "rule",
				shipBy: input.shipBy,
				notes: input.notes,
			},
			items,
		)

		if (inserted) {
			const sold = yield* Effect.forEach(items, (item) =>
				ids.nextId().pipe(
					Effect.map((movementId) => ({
						id: StockMovementId.make(movementId),
						productId: item.productId,
						quantity: -item.quantity,
						reason: "sold" as const,
						printJobId: Option.none(),
						orderId: Option.some(id),
						at: input.orderedAt,
						notes: Option.none(),
					})),
				),
			)

			yield* stock.insert(sold)
		}

		const stored = yield* orders.findByPlatformOrderId(platform.id, input.platformOrderId)

		if (Option.isNone(stored)) {
			return yield* new DbError({ cause: "the stored order could not be read back" })
		}

		return stored.value
	})

export const recordOrder = (
	input: RecordOrderInput,
): Effect.Effect<
	OrderDetail,
	DbError | ProductNotFound | ListingNotFound | ListingMismatch | FeeRuleNotFound,
	| PlatformRepository
	| ProductRepository
	| ListingRepository
	| OrderRepository
	| StockRepository
	| PrintJobRepository
	| PackagingRepository
	| SettingRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const stored = yield* transactor.run(storeOrder(input))

		return yield* priceOrder(stored)
	}).pipe(Effect.withSpan("recordOrder", { attributes: { "platform.key": input.platform } }))
