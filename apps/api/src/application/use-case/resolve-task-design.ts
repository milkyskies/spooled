import { Effect, Option } from "effect"
import type { DesignId } from "../../domain/models/design"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const resolveTaskDesign = (
	slug: Option.Option<Slug>,
): Effect.Effect<Option.Option<DesignId>, DbError | DesignNotFound, DesignRepository> =>
	Effect.transposeOption(
		Option.map(slug, (value) =>
			getDesignBySlug({ slug: value }).pipe(Effect.map((design) => design.id)),
		),
	)
