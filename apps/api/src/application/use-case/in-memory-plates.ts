import { Effect, Layer, Option } from "effect"
import type { PlateRecord } from "../../domain/models/plate"
import type { PlateId } from "../../domain/models/plate-id"
import type { Product } from "../../domain/models/product"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { type PlatePatch, PlateRepository } from "../../domain/repositories/plate-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"

const unused = () => Effect.die("not used")

type StoredPlates = {
	readonly plates: ReadonlyArray<PlateRecord>
	readonly products?: ReadonlyArray<Product>
	readonly printed?: ReadonlyArray<PlateId>
	readonly queued?: ReadonlyArray<PlateId>
}

// Records the writes, so a test can tell that a refused change wrote nothing.
export const makePlates = ({ plates, products = [], printed = [], queued = [] }: StoredPlates) => {
	const patches: Array<PlatePatch> = []
	const removed: Array<PlateId> = []

	const live = Layer.mergeAll(
		Layer.succeed(PlateRepository, {
			findAll: () => Effect.succeed(plates),
			findById: (id) =>
				Effect.succeed(Option.fromUndefinedOr(plates.find((plate) => plate.id === id))),
			insert: unused,
			update: (_id, patch) => Effect.sync(() => void patches.push(patch)),
			remove: (id) => Effect.sync(() => void removed.push(id)),
			hasPrintJobs: (plate) => Effect.succeed(printed.includes(plate.id)),
			hasQueueEntries: (id) => Effect.succeed(queued.includes(id)),
		}),
		Layer.succeed(ProductRepository, {
			findAll: () => Effect.succeed(products),
			findBySku: (sku) =>
				Effect.succeed(Option.fromUndefinedOr(products.find((product) => product.sku === sku))),
			insert: unused,
			setStockTarget: unused,
			update: unused,
		}),
		Layer.succeed(FilamentRepository, {
			findAll: unused,
			findByKey: () => Effect.succeedNone,
			findByStudioId: () => Effect.succeedNone,
			insert: unused,
			update: unused,
		}),
		Layer.succeed(QueueRepository, {
			lock: () => Effect.void,
			findActive: unused,
			findById: unused,
			findRuns: unused,
			findLastPurposes: () => Effect.succeed(new Map()),
			insert: unused,
			update: unused,
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
	)

	return { live, patches, removed }
}
