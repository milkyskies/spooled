import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { ListedPlate } from "../../domain/models/plate"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { plateReadiness } from "../../domain/services/plate-readiness"
import { getDesignBySlug } from "./get-design-by-slug"
import { readReadinessBooks } from "./read-readiness-books"
import type { ReadinessServices } from "./readiness-services"

export const ListPlatesInput = Schema.Struct({
	designSlug: Schema.optionalKey(Slug),
})
export type ListPlatesInput = typeof ListPlatesInput.Type

const findPlates = ({ designSlug }: ListPlatesInput) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository

		if (designSlug === undefined) return yield* plates.findAll({})

		const design = yield* getDesignBySlug({ slug: designSlug })

		return yield* plates.findAll({ designId: design.id })
	})

export const listPlates = (
	input: ListPlatesInput,
): Effect.Effect<
	ReadonlyArray<ListedPlate>,
	DbError | DesignNotFound,
	DesignRepository | PlateRepository | QueueRepository | ReadinessServices
> =>
	Effect.gen(function* () {
		const plates = yield* findPlates(input)
		const books = yield* readReadinessBooks
		const purposes = yield* (yield* QueueRepository).findLastPurposes(
			plates.map((plate) => plate.id),
		)

		return plates.map(
			(plate) =>
				new ListedPlate({
					...plate,
					readiness: plateReadiness(plate, books),
					lastPurpose: Option.fromUndefinedOr(purposes.get(plate.id)),
				}),
		)
	}).pipe(Effect.withSpan("listPlates"))
