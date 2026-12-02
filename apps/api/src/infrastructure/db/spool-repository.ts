import { and, asc, desc, eq, getColumns, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { SqlClient, SqlError } from "effect/sql"
import { ListedSpool, Spool, type SpoolId } from "../../domain/models/spool"
import { SpoolChange, type SpoolChangeKind } from "../../domain/models/spool-change"
import { DbError } from "../../domain/repositories/db-error"
import {
	type GramsChange,
	type NewSpool,
	type SpoolFilter,
	type SpoolOpening,
	type SpoolPatch,
	SpoolRepository,
} from "../../domain/repositories/spool-repository"
import { rowReaders, wrapDbError } from "./query"
import { filamentTable, spoolChangeTable, spoolTable } from "./schema"

const spools = rowReaders(Spool)
const listedSpools = rowReaders(ListedSpool)
const changes = rowReaders(SpoolChange)

type ChangeRow = Omit<GramsChange, "kind"> & { readonly kind: SpoolChangeKind }

export const SpoolRepositoryLive = Layer.effect(
	SpoolRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()
		const sqlClient = yield* SqlClient.SqlClient
		const inTransaction = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
			sqlClient
				.withTransaction(effect)
				.pipe(
					Effect.mapError((error) =>
						SqlError.isSqlError(error) ? new DbError({ cause: error }) : error,
					),
				)

		// The row's grams are worked out from the stored remainder in the same statement, and the remainder is then set to the sum of the rows, so the two cannot drift apart. The clock time, not the transaction's start, orders several rows saved in one transaction.
		const writeChange = (id: SpoolId, change: ChangeRow) =>
			Effect.gen(function* () {
				yield* wrapDbError(
					db.execute(sql`
						insert into ${spoolChangeTable} (id, spool_id, kind, grams, left_grams, at, actor, reason, print_job_id, created_at, updated_at)
						select gen_random_uuid(), ${spoolTable.id}, ${change.kind}, ${change.toGrams} - ${spoolTable.remainingGrams}, ${change.toGrams}, ${change.at}, ${change.actor}, ${Option.getOrNull(change.reason)}, ${Option.getOrNull(change.printJobId)}, clock_timestamp(), clock_timestamp()
						from ${spoolTable}
						where ${spoolTable.id} = ${id}
					`),
				)

				const total = db
					.select({ grams: sql`coalesce(sum(${spoolChangeTable.grams}), 0)` })
					.from(spoolChangeTable)
					.where(eq(spoolChangeTable.spoolId, id))

				return yield* spools.first(
					db
						.update(spoolTable)
						.set({ remainingGrams: sql`(${total})`, updatedAt: sql`now()` })
						.where(eq(spoolTable.id, id))
						.returning(),
				)
			})

		const changeGrams = (id: SpoolId, change: GramsChange) => inTransaction(writeChange(id, change))

		const findChanges = (id: SpoolId) =>
			changes.many(
				db
					.select()
					.from(spoolChangeTable)
					.where(eq(spoolChangeTable.spoolId, id))
					.orderBy(desc(spoolChangeTable.createdAt)),
			)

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

		const insert = (spool: NewSpool, { grams, ...opening }: SpoolOpening) =>
			inTransaction(
				Effect.gen(function* () {
					yield* wrapDbError(
						db
							.insert(spoolTable)
							.values({ ...spool, remainingGrams: 0, notes: Option.getOrNull(spool.notes) }),
					)

					return yield* writeChange(spool.id, { ...opening, toGrams: grams })
				}),
			).pipe(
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
						status: patch.status,
						notes: patch.notes && Option.getOrNull(patch.notes),
						lastDriedOn: patch.lastDriedOn && Option.getOrNull(patch.lastDriedOn),
						updatedAt: sql`now()`,
					})
					.where(eq(spoolTable.id, id))
					.returning(),
			)

		return SpoolRepository.of({
			findAll,
			findById,
			findForUpdate,
			insert,
			update,
			changeGrams,
			findChanges,
		})
	}),
)
