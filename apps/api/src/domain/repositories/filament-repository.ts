import { Context, type Effect, type Option } from "effect"
import type { Filament, StudioFilamentId } from "../models/filament"
import type { FilamentKey } from "../models/values"
import type { DbError } from "./db-error"

export type NewFilament = Pick<
	Filament,
	| "id"
	| "key"
	| "productLine"
	| "studioId"
	| "name"
	| "brand"
	| "material"
	| "colourHex"
	| "diameterMm"
	| "speckleColourHex"
	| "notes"
	| "nozzleSettings"
	| "bedSettings"
	| "limits"
>

// An absent key keeps the stored value. A list replaces the stored one.
export type FilamentPatch = Partial<Omit<NewFilament, "id" | "key" | "studioId">>

export class FilamentRepository extends Context.Service<
	FilamentRepository,
	{
		readonly findAll: () => Effect.Effect<ReadonlyArray<Filament>, DbError>
		readonly findByKey: (key: FilamentKey) => Effect.Effect<Option.Option<Filament>, DbError>
		readonly findByStudioId: (
			studioId: StudioFilamentId,
		) => Effect.Effect<Option.Option<Filament>, DbError>
		// None means the key is already taken.
		readonly insert: (filament: NewFilament) => Effect.Effect<Option.Option<Filament>, DbError>
		// None means no filament has the key.
		readonly update: (
			key: FilamentKey,
			patch: FilamentPatch,
		) => Effect.Effect<Option.Option<Filament>, DbError>
	}
>()("FilamentRepository") {}
