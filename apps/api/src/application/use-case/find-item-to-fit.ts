import { Effect, Option } from "effect"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { BedRetired } from "../../domain/models/bed-retired"
import type { NozzlePosition } from "../../domain/models/fitted-position"
import { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { NozzleRetired } from "../../domain/models/nozzle-retired"
import type { BedKey, NozzleKey } from "../../domain/models/values"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { fitsPosition } from "../../domain/services/nozzle-side"

export const nozzleToFit = (position: NozzlePosition, key: NozzleKey) =>
	Effect.gen(function* () {
		const nozzles = yield* NozzleRepository
		const found = yield* nozzles.findByKey(key)

		if (Option.isNone(found)) {
			return yield* new NozzleNotFound({ key })
		}

		if (Option.isSome(found.value.retiredAt)) {
			return yield* new NozzleRetired({ key })
		}

		if (!fitsPosition(found.value, position)) {
			return yield* new NozzleDoesNotFit({ key, position, fits: found.value.fits })
		}

		return found.value
	})

export const bedToFit = (key: BedKey) =>
	Effect.gen(function* () {
		const beds = yield* BedRepository
		const found = yield* beds.findByKey(key)

		if (Option.isNone(found)) {
			return yield* new BedNotFound({ key })
		}

		if (Option.isSome(found.value.retiredAt)) {
			return yield* new BedRetired({ key })
		}

		return found.value
	})
