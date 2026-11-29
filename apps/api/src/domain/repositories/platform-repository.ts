import { Context, type Effect, type Option } from "effect"
import type { Platform, PlatformFee, PlatformId, PlatformKey } from "../models/platform"
import type { DbError } from "./db-error"

export type NewPlatformFee = Pick<
	PlatformFee,
	"id" | "platformId" | "startsOn" | "percentBasisPoints" | "fixedYen" | "appliesTo"
>

export class PlatformRepository extends Context.Service<
	PlatformRepository,
	{
		readonly findAll: () => Effect.Effect<ReadonlyArray<Platform>, DbError>
		readonly findByKey: (key: PlatformKey) => Effect.Effect<Option.Option<Platform>, DbError>
		// Without a platform id this returns the rules of every platform.
		readonly findFees: (
			platformId?: PlatformId,
		) => Effect.Effect<ReadonlyArray<PlatformFee>, DbError>
		// A rule that starts on the same day for the same platform is replaced and keeps its id.
		readonly upsertFee: (fee: NewPlatformFee) => Effect.Effect<PlatformFee, DbError>
	}
>()("PlatformRepository") {}
