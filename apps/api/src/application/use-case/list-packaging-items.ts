import { Effect, Schema } from "effect"
import type { PackagingItem } from "../../domain/models/packaging"
import type { DbError } from "../../domain/repositories/db-error"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"

export const ListPackagingItemsInput = Schema.Struct({})
export type ListPackagingItemsInput = typeof ListPackagingItemsInput.Type

export const listPackagingItems = (
	_input: ListPackagingItemsInput,
): Effect.Effect<ReadonlyArray<PackagingItem>, DbError, PackagingRepository> =>
	Effect.gen(function* () {
		const packaging = yield* PackagingRepository

		return yield* packaging.findItems()
	}).pipe(Effect.withSpan("listPackagingItems"))
