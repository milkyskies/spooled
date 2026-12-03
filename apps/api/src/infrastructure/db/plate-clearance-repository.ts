import { desc } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import {
	PlateClearance,
	PlateClearanceState,
	PlateClearer,
	unknownClearance,
} from "../../domain/models/plate-clearance"
import { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"
import { wrapDbError } from "./query"
import { plateClearanceTable } from "./schema"

const Row = Schema.Struct({
	state: PlateClearanceState,
	clearedBy: Schema.OptionFromNullOr(PlateClearer),
	at: Schema.Date,
})

const decodeRow = Schema.decodeUnknownEffect(Row)
const encodeClearer = Schema.encodeEffect(Schema.OptionFromNullOr(PlateClearer))

export const PlateClearanceRepositoryLive = Layer.effect(
	PlateClearanceRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const current = () =>
			wrapDbError(
				db
					.select()
					.from(plateClearanceTable)
					.orderBy(desc(plateClearanceTable.at))
					.limit(1)
					.pipe(
						Effect.flatMap(([row]) =>
							row === undefined
								? Effect.succeed(unknownClearance)
								: decodeRow(row).pipe(
										Effect.map(
											({ state, clearedBy, at }) =>
												new PlateClearance({ state, clearedBy, changedAt: Option.some(at) }),
										),
									),
						),
					),
			)

		return PlateClearanceRepository.of({
			current,
			record: ({ state, clearedBy, at, sender }) =>
				wrapDbError(
					encodeClearer(clearedBy).pipe(
						Effect.flatMap((encoded) =>
							db.insert(plateClearanceTable).values({ state, clearedBy: encoded, sender, at }),
						),
						Effect.asVoid,
					),
				),
		})
	}),
)
