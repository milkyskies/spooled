import { and, asc, desc, eq, getColumns, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { ListedSpool, Spool, type SpoolId } from "../../domain/models/spool"
import { DbError } from "../../domain/repositories/db-error"
import {
	type NewSpool,
	type SpoolFilter,
	type SpoolPatch,
	SpoolRepository,
} from "../../domain/repositories/spool-repository"
import { rowReaders } from "./query"
import { filamentTable, spoolTable } from "./schema"

const spools = rowReaders(Spool)
const listedSpools = rowReaders(ListedSpool)

export const SpoolRepositoryLive = Layer.effect(
	SpoolRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = (filter: SpoolFilter) =>
			listedSpools.many(
				db
					.select({ ...getColumns(spoolTable), filamentKey: filamentTable.key })
					.from(spoolTable)
					.innerJoin(filamentTable, eq(spoolTable.filamentId, filamentTable.id))
					.where(
						and(
							filter.status && eq(spoolTable.status, filter.status),
							filter.filamentId && eq(spoolTable.filamentId, filter.filamentId),
						),
					)
					.orderBy(desc(spoolTable.purchasedOn), asc(spoolTable.id)),
			)

		const findById = (id: SpoolId) =>
			spools.first(db.select().from(spoolTable).where(eq(spoolTable.id, id)))

		const findForUpdate = (id: SpoolId) =>
			spools.first(db.select().from(spoolTable).where(eq(spoolTable.id, id)).for("update"))

		const insert = (spool: NewSpool) =>
			spools
				.first(
					db
						.insert(spoolTable)
						.values({ ...spool, notes: Option.getOrNull(spool.notes) })
						.returning(),
				)
				.pipe(
					Effect.flatMap(
						Option.match({
							onNone: () => Effect.fail(new DbError({ cause: "insert returned no rows" })),
							onSome: (inserted) => Effect.succeed(inserted),
						}),
					),
				)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: SpoolId, patch: SpoolPatch) =>
			spools.first(
				db
					.update(spoolTable)
					.set({
						shop: patch.shop,
						purchasedOn: patch.purchasedOn,
						priceYen: patch.priceYen,
						netGrams: patch.netGrams,
						remainingGrams: patch.remainingGrams,
						status: patch.status,
						notes: patch.notes && Option.getOrNull(patch.notes),
						lastDriedOn: patch.lastDriedOn && Option.getOrNull(patch.lastDriedOn),
						updatedAt: sql`now()`,
					})
					.where(eq(spoolTable.id, id))
					.returning(),
			)

		return SpoolRepository.of({ findAll, findById, findForUpdate, insert, update })
	}),
)
