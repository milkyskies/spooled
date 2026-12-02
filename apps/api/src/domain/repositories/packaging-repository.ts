import { Context, type Effect, type Option } from "effect"
import type { PackagingItem, PackagingLine } from "../models/packaging"
import type { ProductId } from "../models/product"
import type { DbError } from "./db-error"

export type NewPackagingItem = Pick<PackagingItem, "id" | "name" | "unitCostYen" | "notes" | "kind">

export type NewProductPackaging = Pick<PackagingLine, "packagingItemId" | "quantity">

export class PackagingRepository extends Context.Service<
	PackagingRepository,
	{
		readonly findItems: () => Effect.Effect<ReadonlyArray<PackagingItem>, DbError>
		// None means the name is already taken.
		readonly insertItem: (
			item: NewPackagingItem,
		) => Effect.Effect<Option.Option<PackagingItem>, DbError>
		readonly findLines: (filter: {
			readonly productId?: ProductId
		}) => Effect.Effect<ReadonlyArray<PackagingLine>, DbError>
		// Removes the product's current packaging before writing the new one, so run it in a transaction.
		readonly replaceForProduct: (
			productId: ProductId,
			packaging: ReadonlyArray<NewProductPackaging>,
		) => Effect.Effect<void, DbError>
	}
>()("PackagingRepository") {}
