import { Context, type Effect, type Option } from "effect"
import type { FilamentId } from "../models/filament"
import type { PrintJobId } from "../models/print-job-id"
import type { ListedSpool, Spool, SpoolId, SpoolStatus } from "../models/spool"
import type { SpoolChange, SpoolChangeKind, SpoolOpeningKind } from "../models/spool-change"
import type { Grams } from "../models/values"
import type { DbError } from "./db-error"

export type NewSpool = Pick<
	Spool,
	"id" | "filamentId" | "shop" | "purchasedOn" | "priceYen" | "netGrams" | "status" | "notes"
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
	readonly status?: SpoolStatus
	readonly notes?: Option.Option<string>
	readonly lastDriedOn?: Option.Option<Spool["purchasedOn"]>
}

type ChangeFacts = {
	readonly at: Date
	readonly actor: string
	readonly reason: Option.Option<string>
	readonly printJobId: Option.Option<PrintJobId>
}

// The grams a spool starts with, written as the first row of its list.
export type SpoolOpening = ChangeFacts & {
	readonly kind: SpoolOpeningKind
	readonly grams: Grams
}

export type GramsChange = ChangeFacts & {
	readonly kind: Exclude<SpoolChangeKind, "opening" | SpoolOpeningKind>
	readonly toGrams: Grams
}

export class SpoolRepository extends Context.Service<
	SpoolRepository,
	{
		readonly findAll: (filter: SpoolFilter) => Effect.Effect<ReadonlyArray<ListedSpool>, DbError>
		readonly findById: (id: SpoolId) => Effect.Effect<Option.Option<Spool>, DbError>
		// Locks the row until the surrounding transaction ends, so two jobs on one spool deduct one after the other.
		readonly findForUpdate: (id: SpoolId) => Effect.Effect<Option.Option<Spool>, DbError>
		readonly insert: (spool: NewSpool, opening: SpoolOpening) => Effect.Effect<Spool, DbError>
		// The only way to change a spool's grams: adds one row to its list and sets the grams left to the sum of the rows. None means no spool has the id.
		readonly changeGrams: (
			id: SpoolId,
			change: GramsChange,
		) => Effect.Effect<Option.Option<Spool>, DbError>
		// Newest first, in the order the rows were saved.
		readonly findChanges: (id: SpoolId) => Effect.Effect<ReadonlyArray<SpoolChange>, DbError>
		// None means no spool has the id.
		readonly update: (
			id: SpoolId,
			patch: SpoolPatch,
		) => Effect.Effect<Option.Option<Spool>, DbError>
	}
>()("SpoolRepository") {}
