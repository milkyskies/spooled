import { Context, type Effect, type Option } from "effect"
import type { Design, DesignStatus } from "../models/design"
import type { DuplicateDesignSlug } from "../models/duplicate-design-slug"
import type { Slug } from "../models/values"
import type { DbError } from "./db-error"

export type NewDesign = Pick<Design, "id" | "slug" | "name" | "status" | "notes">

// An absent key keeps the stored value.
export type DesignPatch = {
	readonly slug?: Slug | undefined
	readonly name?: string
	readonly status?: DesignStatus
	readonly notes?: Option.Option<string>
}

export class DesignRepository extends Context.Service<
	DesignRepository,
	{
		readonly findAll: () => Effect.Effect<ReadonlyArray<Design>, DbError>
		// A slug the design held before a rename finds it too.
		readonly findBySlug: (slug: Slug) => Effect.Effect<Option.Option<Design>, DbError>
		// None means the slug is already taken.
		readonly insert: (design: NewDesign) => Effect.Effect<Option.Option<Design>, DbError>
		// None means no design has the slug. A new slug moves the old one to an alias and moves the log of who wrote to the design with it, so run it in a transaction. DuplicateDesignSlug means another design holds the new slug.
		readonly update: (
			slug: Slug,
			patch: DesignPatch,
		) => Effect.Effect<Option.Option<Design>, DbError | DuplicateDesignSlug>
	}
>()("DesignRepository") {}
