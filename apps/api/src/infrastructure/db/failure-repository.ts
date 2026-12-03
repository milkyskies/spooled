import { desc } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Schema } from "effect"
import { FailureRecord } from "../../domain/models/failure-record"
import { FailureRepository } from "../../domain/repositories/failure-repository"
import { wrapDbError } from "./query"
import { failureTable } from "./schema"

const Row = Schema.Struct({
	id: Schema.String,
	at: Schema.Date,
	source: Schema.String,
	context: Schema.Record(Schema.String, Schema.Unknown),
	kind: Schema.String,
	message: Schema.String,
	retry: Schema.String,
	fix: Schema.NullOr(Schema.String),
	detail: Schema.NullOr(Schema.Unknown),
})

const decodeRow = Schema.decodeUnknownEffect(Row)
const decodeRecord = Schema.decodeUnknownEffect(FailureRecord)

const recordOf = (row: unknown) =>
	decodeRow(row).pipe(
		Effect.flatMap(({ id, at, source, context, kind, message, retry, fix, detail }) =>
			decodeRecord({
				id,
				at,
				source,
				context,
				failure: {
					kind,
					message,
					retry,
					...(fix === null ? {} : { fix }),
					...(detail === null ? {} : { detail }),
				},
			}),
		),
	)

export const FailureRepositoryLive = Layer.effect(
	FailureRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		return FailureRepository.of({
			insert: ({ id, at, source, context, failure }) =>
				wrapDbError(
					db
						.insert(failureTable)
						.values({
							id,
							at,
							source,
							context,
							kind: failure.kind,
							message: failure.message,
							retry: failure.retry,
							fix: failure.fix ?? null,
							detail: failure.detail ?? null,
						})
						.pipe(Effect.asVoid),
				),
			latest: (limit) =>
				wrapDbError(
					db
						.select()
						.from(failureTable)
						.orderBy(desc(failureTable.at))
						.limit(limit)
						.pipe(Effect.flatMap((rows) => Effect.forEach(rows, recordOf))),
				),
		})
	}),
)
