import { Effect, Option } from "effect"
import { BedNotFound } from "../../domain/models/bed-not-found"
import type { NozzlePosition } from "../../domain/models/fitted-position"
import { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import type { BedKey, NozzleKey } from "../../domain/models/values"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { fitsPosition } from "../../domain/services/nozzle-side"

// A retired nozzle or build plate can still be named, because an old print may have run with it.
export const resolvePrintNozzle = (position: NozzlePosition, key: Option.Option<NozzleKey>) =>
	Effect.gen(function* () {
		const nozzles = yield* NozzleRepository

		if (Option.isNone(key)) return Option.none()

		const found = yield* nozzles.findByKey(key.value)

		if (Option.isNone(found)) {
			return yield* new NozzleNotFound({ key: key.value })
		}

		if (!fitsPosition(found.value, position)) {
			return yield* new NozzleDoesNotFit({ key: key.value, position, fits: found.value.fits })
		}

		return Option.some(found.value.id)
	})

export const resolvePrintBed = (key: Option.Option<BedKey>) =>
	Effect.gen(function* () {
		const beds = yield* BedRepository

		if (Option.isNone(key)) return Option.none()

		const found = yield* beds.findByKey(key.value)

		if (Option.isNone(found)) {
			return yield* new BedNotFound({ key: key.value })
		}

		return Option.some(found.value.id)
	})
