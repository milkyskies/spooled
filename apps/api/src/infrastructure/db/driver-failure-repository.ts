import { desc } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Schema } from "effect"
import { DriverFailure } from "../../domain/models/driver-failure"
import { DriverFailureRecord } from "../../domain/models/driver-failure-record"
import { DriverFailureRepository } from "../../domain/repositories/driver-failure-repository"
import { wrapDbError } from "./query"
import { driverFailureTable } from "./schema"

const Row = Schema.Struct({
	id: Schema.String,
	at: Schema.Date,
	command: Schema.Record(Schema.String, Schema.Unknown),
	kind: Schema.String,
	message: Schema.String,
	retry: Schema.String,
	fix: Schema.NullOr(Schema.String),
	detail: Schema.NullOr(Schema.Unknown),
})

const decodeRow = Schema.decodeUnknownEffect(Row)
const decodeFailure = Schema.decodeUnknownEffect(DriverFailure)

const recordOf = (row: unknown) =>
	decodeRow(row).pipe(
		Effect.flatMap(({ id, at, command, kind, message, retry, fix, detail }) =>
			decodeFailure({
				kind,
				message,
				retry,
				...(fix === null ? {} : { fix }),
				...(detail === null ? {} : { detail }),
			}).pipe(Effect.map((failure) => new DriverFailureRecord({ id, at, command, failure }))),
		),
	)

export const DriverFailureRepositoryLive = Layer.effect(
	DriverFailureRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		return DriverFailureRepository.of({
			insert: ({ id, at, command, failure }) =>
				wrapDbError(
					db
						.insert(driverFailureTable)
						.values({
							id,
							at,
							command,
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
						.from(driverFailureTable)
						.orderBy(desc(driverFailureTable.at))
						.limit(limit)
						.pipe(Effect.flatMap((rows) => Effect.forEach(rows, recordOf))),
				),
		})
	}),
)
