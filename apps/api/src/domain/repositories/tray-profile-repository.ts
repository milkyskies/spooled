import { Context, type Effect, type Option } from "effect"
import type { TrayProfile } from "../models/tray-profile"
import type { DbError } from "./db-error"

export type TrayProfileKey = Pick<TrayProfile, "presetId" | "material" | "colourHex">

export type NewTrayProfile = Pick<TrayProfile, "id" | "filamentId"> & TrayProfileKey

export class TrayProfileRepository extends Context.Service<
	TrayProfileRepository,
	{
		readonly find: (key: TrayProfileKey) => Effect.Effect<Option.Option<TrayProfile>, DbError>
		// Creates the profile, or gives the stored one for the same tray values the new filament.
		readonly save: (profile: NewTrayProfile) => Effect.Effect<void, DbError>
	}
>()("TrayProfileRepository") {}
