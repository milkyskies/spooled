import { Context, type Effect, type Option } from "effect"
import type { FilamentId } from "../models/filament"
import type { ListedSpool, Spool, SpoolId, SpoolStatus } from "../models/spool"
import type { Grams } from "../models/values"
import type { DbError } from "./db-error"

export type NewSpool = Pick<
	Spool,
	| "id"
	| "filamentId"
	| "shop"
	| "purchasedOn"
	| "priceYen"
	| "netGrams"
	| "remainingGrams"
	| "status"
	| "notes"
>

export type SpoolFilter = {
	readonly status?: SpoolStatus
	readonly filamentId?: FilamentId
}

// An absent key keeps the stored value.
export type SpoolPatch = {
	readonly shop?: Spool["shop"]
	readonly purchasedOn?: Spool["purchasedOn"]
	readonly priceYen?: Spool["priceYen"]
	readonly netGrams?: Spool["netGrams"]
	readonly remainingGrams?: Grams
	readonly status?: SpoolStatus
	readonly notes?: Option.Option<string>
	readonly lastDriedOn?: Option.Option<Spool["purchasedOn"]>
}

export class SpoolRepository extends Context.Service<
	SpoolRepository,
	{
		readonly findAll: (filter: SpoolFilter) => Effect.Effect<ReadonlyArray<ListedSpool>, DbError>
		readonly findById: (id: SpoolId) => Effect.Effect<Option.Option<Spool>, DbError>
		// Locks the row until the surrounding transaction ends, so two jobs on one spool deduct one after the other.
		readonly findForUpdate: (id: SpoolId) => Effect.Effect<Option.Option<Spool>, DbError>
		readonly insert: (spool: NewSpool) => Effect.Effect<Spool, DbError>
		// None means no spool has the id.
		readonly update: (
			id: SpoolId,
			patch: SpoolPatch,
		) => Effect.Effect<Option.Option<Spool>, DbError>
	}
>()("SpoolRepository") {}
