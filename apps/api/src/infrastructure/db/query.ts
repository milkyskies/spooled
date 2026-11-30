import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors"
import { Array as Arr, Cause, Effect, Option, Schema } from "effect"
import { SqlError } from "effect/sql"
import { DbError } from "../../domain/repositories/db-error"

export const wrapDbError = <A, E, R>(
	effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, DbError, R> => effect.pipe(Effect.mapError((cause) => new DbError({ cause })))

// A domain model's encoded form is its row shape, so decoding a row is the whole row-to-domain conversion.
export const rowReaders = <A, I>(model: Schema.Codec<A, I>) => {
	const decode = Schema.decodeUnknownEffect(Schema.Array(model))

	const many = <E, R>(query: Effect.Effect<ReadonlyArray<unknown>, E, R>) =>
		wrapDbError(query.pipe(Effect.flatMap((rows) => decode(rows))))

	const first = <E, R>(query: Effect.Effect<ReadonlyArray<unknown>, E, R>) =>
		many(query).pipe(Effect.map(Arr.head))

	return { many, first }
}

const PostgresError = Schema.Struct({ constraint: Schema.String })

// Drizzle's query error holds the SQL client's error inside a Cause, and the reason's own cause carries the fields Postgres sent. None means the write failed for another reason.
export const violatedConstraint = (error: DbError): Option.Option<string> =>
	Option.liftPredicate(error.cause, (cause) => cause instanceof EffectDrizzleQueryError).pipe(
		Option.flatMap((query) => Option.liftPredicate(query.cause, Cause.isCause)),
		Option.flatMap(Cause.findErrorOption),
		Option.filter(SqlError.isSqlError),
		Option.flatMap((sqlError) => Schema.decodeUnknownOption(PostgresError)(sqlError.reason.cause)),
		Option.map((postgres) => postgres.constraint),
	)
