import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { PlateRecord } from "../../domain/models/plate"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const ListPlatesInput = Schema.Struct({
	designSlug: Schema.optionalKey(Slug),
})
export type ListPlatesInput = typeof ListPlatesInput.Type

export const listPlates = (
	input: ListPlatesInput,
): Effect.Effect<
	ReadonlyArray<PlateRecord>,
	DbError | DesignNotFound,
	DesignRepository | PlateRepository
> =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository

		if (input.designSlug === undefined) return yield* plates.findAll({})

		const design = yield* getDesignBySlug({ slug: input.designSlug })

		return yield* plates.findAll({ designId: design.id })
	}).pipe(Effect.withSpan("listPlates"))
