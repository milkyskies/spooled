import { Context, type Effect, type Option } from "effect"
import type { Filament } from "../models/filament"
import type { FilamentKey } from "../models/values"
import type { DbError } from "./db-error"

export type NewFilament = Pick<
	Filament,
	"id" | "key" | "name" | "brand" | "material" | "colourHex" | "diameterMm"
>

export type FilamentPatch = Partial<
	Pick<Filament, "name" | "brand" | "material" | "colourHex" | "diameterMm">
>

export class FilamentRepository extends Context.Service<
	FilamentRepository,
	{
		readonly findAll: () => Effect.Effect<ReadonlyArray<Filament>, DbError>
		readonly findByKey: (key: FilamentKey) => Effect.Effect<Option.Option<Filament>, DbError>
		// None means the key is already taken.
		readonly insert: (filament: NewFilament) => Effect.Effect<Option.Option<Filament>, DbError>
		// None means no filament has the key.
		readonly update: (
			key: FilamentKey,
			patch: FilamentPatch,
		) => Effect.Effect<Option.Option<Filament>, DbError>
	}
>()("FilamentRepository") {}
