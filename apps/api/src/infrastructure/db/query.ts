import { Array as Arr, Effect, Schema } from "effect"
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
