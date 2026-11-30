import { Effect, Option, Schema } from "effect"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { BedRetired } from "../../domain/models/bed-retired"
import { type Fitted, StoredBedPosition, StoredNozzlePosition } from "../../domain/models/fitted"
import { FittedPosition, type NozzlePosition } from "../../domain/models/fitted-position"
import { NothingToRemember } from "../../domain/models/nothing-to-remember"
import type { Nozzle } from "../../domain/models/nozzle"
import { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { NozzleRetired } from "../../domain/models/nozzle-retired"
import { BedKey, FittedItemKey, NozzleKey } from "../../domain/models/values"
import { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { allNozzlePositions, bedPosition } from "../../domain/services/match-fitted"
import { fitsPosition } from "../../domain/services/nozzle-side"
import { readFitted } from "./read-fitted"
import { refitOpenNozzles } from "./refit-open-positions"

export const SetFittedChanges = Schema.Struct({
	key: Schema.OptionFromNullOr(
		FittedItemKey.annotate({
			description:
				"The key of the nozzle or build plate now in the position. Pass null when the position is empty. An item fitted in another position moves.",
		}),
	),
	remember: Schema.optionalKey(
		Schema.Boolean.annotate({
			description:
				"True also writes the serial or plate id the printer reports for this position onto the item, so the printer's report finds it next time. Ask the owner first, and only when canRemember is true.",
		}),
	),
})

export const SetFittedInput = Schema.Struct({
	position: FittedPosition.annotate({
		description:
			"left-nozzle is the direct drive, right-nozzle the bowden, and bed the removable build plate.",
	}),
	...SetFittedChanges.fields,
})
export type SetFittedInput = typeof SetFittedInput.Type

const nozzleToFit = (position: NozzlePosition, key: NozzleKey) =>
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

const bedToFit = (key: BedKey) =>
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

// One nozzle sits in one place, so fitting it also empties the position it was recorded in before.
const fitNozzle = (position: NozzlePosition, nozzle: Option.Option<Nozzle>) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const positions = allNozzlePositions(yield* fitted.findNozzles())
		const nozzleId = Option.map(nozzle, ({ id }) => id)

		yield* fitted.saveNozzles(
			positions.map((stored) => {
				if (stored.position === position) {
					return new StoredNozzlePosition({
						...stored,
						nozzleId,
						assignment: "manual",
						candidateNozzleIds: [],
					})
				}

				const moved = Option.isSome(nozzleId) && Option.contains(stored.nozzleId, nozzleId.value)

				return moved
					? new StoredNozzlePosition({ ...stored, nozzleId: Option.none(), assignment: "auto" })
					: stored
			}),
		)
	})

const rememberSerial = (position: NozzlePosition) =>
	Effect.gen(function* () {
		const nozzles = yield* NozzleRepository
		const fitted = yield* readFitted
		const at = position === "left-nozzle" ? fitted.leftNozzle : fitted.rightNozzle
		const serial = Option.flatMap(at.reported, (reported) => reported.serial)

		if (!at.canRemember || Option.isNone(at.nozzle) || Option.isNone(serial)) {
			return yield* new NothingToRemember({ position })
		}

		// The lock is held and the serial is free, and the patch names no workshop item.
		yield* nozzles.update(at.nozzle.value.key, { serial }).pipe(
			Effect.catchTags({
				DuplicateNozzleSerial: (error) => Effect.die(error),
				WorkshopItemNotFound: (error) => Effect.die(error),
			}),
		)
	})

const rememberBedId = Effect.gen(function* () {
	const beds = yield* BedRepository
	const { bed } = yield* readFitted

	if (!bed.canRemember || Option.isNone(bed.bed)) {
		return yield* new NothingToRemember({ position: "bed" })
	}

	yield* beds
		.update(bed.bed.value.key, { reportedId: bed.reportedId })
		.pipe(Effect.catchTag("WorkshopItemNotFound", (error) => Effect.die(error)))
})

const setNozzle = (position: NozzlePosition, input: SetFittedInput) =>
	Effect.gen(function* () {
		const nozzle = yield* Effect.transposeOption(
			Option.map(input.key, (key) => nozzleToFit(position, NozzleKey.make(key))),
		)

		yield* fitNozzle(position, nozzle)

		if (input.remember === true) yield* rememberSerial(position)

		yield* refitOpenNozzles
	})

const setBed = (input: SetFittedInput) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const bed = yield* Effect.transposeOption(
			Option.map(input.key, (key) => bedToFit(BedKey.make(key))),
		)

		yield* fitted.saveBed(
			new StoredBedPosition({
				...bedPosition(yield* fitted.findBed()),
				bedId: Option.map(bed, ({ id }) => id),
				assignment: "manual",
				candidateBedIds: [],
			}),
		)

		if (input.remember === true) yield* rememberBedId
	})

const store = (input: SetFittedInput) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository

		yield* fitted.lock()

		yield* input.position === "bed" ? setBed(input) : setNozzle(input.position, input)

		return yield* readFitted
	})

export const setFitted = (
	input: SetFittedInput,
): Effect.Effect<
	Fitted,
	| DbError
	| NozzleNotFound
	| NozzleRetired
	| NozzleDoesNotFit
	| BedNotFound
	| BedRetired
	| NothingToRemember,
	FittedRepository | NozzleRepository | BedRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(Effect.withSpan("setFitted", { attributes: { "fitted.position": input.position } }))
