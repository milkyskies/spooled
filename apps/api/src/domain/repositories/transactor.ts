import { Context, type Effect } from "effect"
import type { DbError } from "./db-error"

export class Transactor extends Context.Service<
	Transactor,
	{
		// Every repository write inside the effect commits together, and any failure rolls all of them back.
		readonly run: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E | DbError, R>
	}
>()("Transactor") {}
