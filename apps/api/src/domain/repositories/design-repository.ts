import { Context, type Effect, type Option } from "effect"
import type { Design, DesignStatus } from "../models/design"
import type { Slug } from "../models/values"
import type { DbError } from "./db-error"

export type NewDesign = Pick<Design, "id" | "slug" | "name" | "status" | "nextStep" | "notes">

// An absent key keeps the stored value.
export type DesignPatch = {
	readonly name?: string
	readonly status?: DesignStatus
	readonly nextStep?: Option.Option<string>
	readonly notes?: Option.Option<string>
}

export class DesignRepository extends Context.Service<
	DesignRepository,
	{
		readonly findAll: () => Effect.Effect<ReadonlyArray<Design>, DbError>
		readonly findBySlug: (slug: Slug) => Effect.Effect<Option.Option<Design>, DbError>
		// None means the slug is already taken.
		readonly insert: (design: NewDesign) => Effect.Effect<Option.Option<Design>, DbError>
		// None means no design has the slug.
		readonly update: (
			slug: Slug,
			patch: DesignPatch,
		) => Effect.Effect<Option.Option<Design>, DbError>
	}
>()("DesignRepository") {}
