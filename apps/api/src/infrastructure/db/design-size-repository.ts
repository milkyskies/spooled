import { asc, eq, inArray } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer } from "effect"
import type { DesignId } from "../../domain/models/design"
import { DesignSizeRecord, type DesignSizeValue } from "../../domain/models/design-size"
import { DesignSizeRepository } from "../../domain/repositories/design-size-repository"
import { rowReaders, wrapDbError } from "./query"
import { designSizeTable, designTable } from "./schema"

const sizes = rowReaders(DesignSizeRecord)

export const DesignSizeRepositoryLive = Layer.effect(
	DesignSizeRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findByDesigns = (designIds: ReadonlyArray<DesignId>) =>
			sizes.many(
				db
					.select()
					.from(designSizeTable)
					.where(inArray(designSizeTable.designId, [...designIds]))
					.orderBy(asc(designSizeTable.designId), asc(designSizeTable.position)),
			)

		const replace = (designId: DesignId, replacement: ReadonlyArray<DesignSizeValue>) =>
			wrapDbError(
				Effect.gen(function* () {
					yield* db
						.select({ id: designTable.id })
						.from(designTable)
						.where(eq(designTable.id, designId))
						.for("no key update")
					yield* db.delete(designSizeTable).where(eq(designSizeTable.designId, designId))

					if (replacement.length === 0) return

					yield* db
						.insert(designSizeTable)
						.values(replacement.map((size, position) => ({ ...size, designId, position })))
				}),
			)

		return DesignSizeRepository.of({ findByDesigns, replace })
	}),
)
