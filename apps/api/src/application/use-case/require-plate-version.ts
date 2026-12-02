import { Effect, Option } from "effect"
import type { PlateVersionId } from "../../domain/models/plate-version"
import { PlateVersionNotFound } from "../../domain/models/plate-version-not-found"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"

export const requirePlateVersion = (id: PlateVersionId) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository
		const found = yield* versions.findById(id)

		if (Option.isNone(found)) {
			return yield* new PlateVersionNotFound({ id })
		}

		return found.value
	})
