import { Effect, Option, Schema } from "effect"
import { DuplicatePackagingItemName } from "../../domain/models/duplicate-packaging-item-name"
import { ItemKind, type PackagingItem, PackagingItemId } from "../../domain/models/packaging"
import { Name, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { IdGenerator } from "../../domain/services/id-generator"

export const CreatePackagingItemInput = Schema.Struct({
	name: Name.annotate({ description: "A unique name, such as A5 padded envelope." }),
	unitCostYen: Yen.annotate({ description: "What one piece costs in yen." }),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
	kind: Schema.optionalKey(ItemKind).annotate({
		description:
			"packaging (the default) ships with the product. part is bought and goes into it, such as an ESP32 or a magnet.",
	}),
})
export type CreatePackagingItemInput = typeof CreatePackagingItemInput.Type

export const createPackagingItem = (
	input: CreatePackagingItemInput,
): Effect.Effect<
	PackagingItem,
	DbError | DuplicatePackagingItemName,
	PackagingRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const packaging = yield* PackagingRepository
		const ids = yield* IdGenerator
		const id = PackagingItemId.make(yield* ids.nextId())
		const inserted = yield* packaging.insertItem({ id, ...input, kind: input.kind ?? "packaging" })

		if (Option.isNone(inserted)) {
			return yield* new DuplicatePackagingItemName({ name: input.name })
		}

		return inserted.value
	}).pipe(Effect.withSpan("createPackagingItem"))
