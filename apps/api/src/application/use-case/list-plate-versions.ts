import { Effect, Option, Schema } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"

export const ListPlateVersionsInput = Schema.Struct({ plateId: PlateId })
export type ListPlateVersionsInput = typeof ListPlateVersionsInput.Type

export const listPlateVersions = ({ plateId }: ListPlateVersionsInput) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const versions = yield* PlateVersionRepository

		if (Option.isNone(yield* plates.findById(plateId))) {
			return yield* new PlateNotFound({ id: plateId })
		}

		return yield* versions.findByPlate(plateId)
	}).pipe(Effect.withSpan("listPlateVersions", { attributes: { "plate.id": plateId } }))
