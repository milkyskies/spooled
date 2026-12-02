import { asc, eq } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { PackagingItem, PackagingLine } from "../../domain/models/packaging"
import type { ProductId } from "../../domain/models/product"
import {
	type NewPackagingItem,
	type NewProductPackaging,
	PackagingRepository,
} from "../../domain/repositories/packaging-repository"
import { rowReaders, wrapDbError } from "./query"
import { packagingItemTable, productPackagingTable } from "./schema"

const items = rowReaders(PackagingItem)
const lines = rowReaders(PackagingLine)

export const PackagingRepositoryLive = Layer.effect(
	PackagingRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findItems = () =>
			items.many(db.select().from(packagingItemTable).orderBy(asc(packagingItemTable.name)))

		const insertItem = (item: NewPackagingItem) =>
			items.first(
				db
					.insert(packagingItemTable)
					.values({ ...item, notes: Option.getOrNull(item.notes) })
					.onConflictDoNothing({ target: packagingItemTable.name })
					.returning(),
			)

		const findLines = (filter: { readonly productId?: ProductId }) =>
			lines.many(
				db
					.select({
						productId: productPackagingTable.productId,
						packagingItemId: productPackagingTable.packagingItemId,
						name: packagingItemTable.name,
						kind: packagingItemTable.kind,
						quantity: productPackagingTable.quantity,
						unitCostYen: packagingItemTable.unitCostYen,
					})
					.from(productPackagingTable)
					.innerJoin(
						packagingItemTable,
						eq(productPackagingTable.packagingItemId, packagingItemTable.id),
					)
					.where(filter.productId && eq(productPackagingTable.productId, filter.productId))
					.orderBy(asc(packagingItemTable.name)),
			)

		const replaceForProduct = (
			productId: ProductId,
			packaging: ReadonlyArray<NewProductPackaging>,
		) =>
			wrapDbError(
				Effect.gen(function* () {
					yield* db
						.delete(productPackagingTable)
						.where(eq(productPackagingTable.productId, productId))

					// Drizzle rejects an insert with no rows.
					if (packaging.length === 0) return

					yield* db
						.insert(productPackagingTable)
						.values(packaging.map((use) => ({ ...use, productId })))
				}),
			)

		return PackagingRepository.of({ findItems, insertItem, findLines, replaceForProduct })
	}),
)
