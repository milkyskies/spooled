import { asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import {
	Platform,
	PlatformFee,
	type PlatformId,
	type PlatformKey,
} from "../../domain/models/platform"
import { DbError } from "../../domain/repositories/db-error"
import {
	type NewPlatformFee,
	PlatformRepository,
} from "../../domain/repositories/platform-repository"
import { rowReaders } from "./query"
import { platformFeeTable, platformTable } from "./schema"

const platforms = rowReaders(Platform)
const fees = rowReaders(PlatformFee)

export const PlatformRepositoryLive = Layer.effect(
	PlatformRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () =>
			platforms.many(db.select().from(platformTable).orderBy(asc(platformTable.key)))

		const findByKey = (key: PlatformKey) =>
			platforms.first(db.select().from(platformTable).where(eq(platformTable.key, key)))

		const findFees = (platformId?: PlatformId) =>
			fees.many(
				db
					.select()
					.from(platformFeeTable)
					.where(platformId && eq(platformFeeTable.platformId, platformId))
					.orderBy(asc(platformFeeTable.startsOn)),
			)

		const upsertFee = (fee: NewPlatformFee) =>
			fees
				.first(
					db
						.insert(platformFeeTable)
						.values(fee)
						.onConflictDoUpdate({
							target: [platformFeeTable.platformId, platformFeeTable.startsOn],
							set: {
								percentBasisPoints: fee.percentBasisPoints,
								fixedYen: fee.fixedYen,
								appliesTo: fee.appliesTo,
								updatedAt: sql`now()`,
							},
						})
						.returning(),
				)
				.pipe(
					Effect.flatMap(
						Option.match({
							onNone: () => Effect.fail(new DbError({ cause: "upsert returned no rows" })),
							onSome: (stored) => Effect.succeed(stored),
						}),
					),
				)

		return PlatformRepository.of({ findAll, findByKey, findFees, upsertFee })
	}),
)
