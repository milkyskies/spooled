import { Context, type Effect, type Option } from "effect"
import type { DuplicateNozzleKey } from "../models/duplicate-nozzle-key"
import type { DuplicateNozzleSerial } from "../models/duplicate-nozzle-serial"
import type { Nozzle } from "../models/nozzle"
import type { NozzleKey } from "../models/values"
import type { WorkshopItemNotFound } from "../models/workshop-item-not-found"
import type { DbError } from "./db-error"

export type NewNozzle = Omit<Nozzle, "createdAt" | "updatedAt" | "retiredAt">

// An absent key keeps the stored value.
export type NozzlePatch = Partial<Omit<Nozzle, "id" | "key" | "createdAt" | "updatedAt">>

export type NozzleWriteError = DbError | DuplicateNozzleSerial | WorkshopItemNotFound

export class NozzleRepository extends Context.Service<
	NozzleRepository,
	{
		// Ordered by key, retired nozzles last.
		readonly findAll: () => Effect.Effect<ReadonlyArray<Nozzle>, DbError>
		readonly findByKey: (key: NozzleKey) => Effect.Effect<Option.Option<Nozzle>, DbError>
		readonly insert: (
			nozzle: NewNozzle,
		) => Effect.Effect<Nozzle, NozzleWriteError | DuplicateNozzleKey>
		// None means no nozzle has the key.
		readonly update: (
			key: NozzleKey,
			patch: NozzlePatch,
		) => Effect.Effect<Option.Option<Nozzle>, NozzleWriteError>
	}
>()("NozzleRepository") {}
