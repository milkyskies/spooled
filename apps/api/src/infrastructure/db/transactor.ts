import { Effect, Layer } from "effect"
import { SqlClient, SqlError } from "effect/sql"
import { DbError } from "../../domain/repositories/db-error"
import { Transactor } from "../../domain/repositories/transactor"

// Drizzle sends its queries through this same SQL client, so every repository call inside joins the transaction.
export const TransactorLive = Layer.effect(
	Transactor,
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient

		return Transactor.of({
			run: (effect) =>
				sql
					.withTransaction(effect)
					.pipe(
						Effect.mapError((error) =>
							SqlError.isSqlError(error) ? new DbError({ cause: error }) : error,
						),
					),
		})
	}),
)
