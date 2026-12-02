import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import {
	OrderId,
	OrderRecord,
	type OrderStatus,
	PlatformOrderId,
	Shipment,
} from "../../domain/models/order"
import { PlatformId } from "../../domain/models/platform"
import { Yen } from "../../domain/models/values"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { RecordShipmentInput, recordShipment } from "./record-shipment"

const orderId = OrderId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b50")

const makeTestLive = (status: OrderStatus) => {
	let stored = new OrderRecord({
		id: orderId,
		platformId: PlatformId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b51"),
		platformKey: "minne",
		platformOrderId: PlatformOrderId.make("M-1001"),
		orderedAt: new Date(0),
		status,
		itemsTotalYen: Yen.make(1500),
		shippingChargedYen: Yen.make(210),
		feeYen: Yen.make(182),
		feeSource: "rule",
		notes: Option.none(),
		items: [],
		shipments: [],
		shipBy: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})
	const unused = () => Effect.die("not used")

	return Layer.mergeAll(
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.succeed("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b52"),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(ProductRepository, {
			setStockTarget: unused,
			update: unused,
			findAll: () => Effect.succeed([]),
			findBySku: unused,
			insert: unused,
		}),
		Layer.succeed(PrintJobRepository, {
			findForUpdate: unused,
			update: unused,
			countPlateRuns: unused,
			findAll: () => Effect.succeed([]),
			findById: unused,
			findByPrinterJobId: unused,
			insert: unused,
		}),
		Layer.succeed(PackagingRepository, {
			findItems: unused,
			insertItem: unused,
			findLines: () => Effect.succeed([]),
			replaceForProduct: unused,
		}),
		Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
		Layer.succeed(OrderRepository, {
			findAll: unused,
			findByPlatformOrderId: unused,
			insert: unused,
			findById: () => Effect.sync(() => Option.some(stored)),
			findForUpdate: () => Effect.sync(() => Option.some(stored)),
			update: (_id, patch) =>
				Effect.sync(() => {
					stored = new OrderRecord({ ...stored, status: patch.status ?? stored.status })

					return true
				}),
			insertShipment: (shipment) =>
				Effect.sync(() => {
					const added = new Shipment({
						...shipment,
						createdAt: new Date(0),
						updatedAt: new Date(0),
					})
					stored = new OrderRecord({ ...stored, shipments: [...stored.shipments, added] })
				}),
		}),
	)
}

const shipOrderThatIs = (status: OrderStatus) =>
	Schema.decodeUnknownEffect(RecordShipmentInput)({
		orderId,
		method: "yu_packet",
		postageYen: 230,
		shippedOn: "2026-11-29",
	}).pipe(Effect.flatMap(recordShipment), Effect.provide(makeTestLive(status)))

describe("recordShipment", () => {
	it.effect("moves a paid order to shipped and takes the postage off its net", () =>
		Effect.gen(function* () {
			const shipped = yield* shipOrderThatIs("paid")

			expect(shipped).toMatchObject({ status: "shipped", netYen: 1298 })
		}),
	)

	it.effect("leaves every other status as it is", () =>
		Effect.gen(function* () {
			for (const status of ["delivered", "cancelled", "refunded"] as const) {
				const shipped = yield* shipOrderThatIs(status)

				expect(shipped.status).toBe(status)
			}
		}),
	)
})
