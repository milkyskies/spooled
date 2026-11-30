import { Context, type Effect, type Option } from "effect"
import type { Bed } from "../models/bed"
import type { DuplicateBedKey } from "../models/duplicate-bed-key"
import type { BedKey } from "../models/values"
import type { WorkshopItemNotFound } from "../models/workshop-item-not-found"
import type { DbError } from "./db-error"

export type NewBed = Omit<Bed, "createdAt" | "updatedAt" | "retiredAt">

// An absent key keeps the stored value.
export type BedPatch = Partial<Omit<Bed, "id" | "key" | "createdAt" | "updatedAt">>

export type BedWriteError = DbError | WorkshopItemNotFound

export class BedRepository extends Context.Service<
	BedRepository,
	{
		// Ordered by key, retired build plates last.
		readonly findAll: () => Effect.Effect<ReadonlyArray<Bed>, DbError>
		readonly findByKey: (key: BedKey) => Effect.Effect<Option.Option<Bed>, DbError>
		readonly insert: (bed: NewBed) => Effect.Effect<Bed, BedWriteError | DuplicateBedKey>
		// None means no build plate has the key.
		readonly update: (
			key: BedKey,
			patch: BedPatch,
		) => Effect.Effect<Option.Option<Bed>, BedWriteError>
	}
>()("BedRepository") {}
