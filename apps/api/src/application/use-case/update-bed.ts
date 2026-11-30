import { Effect, Option, Schema, Struct } from "effect"
import { type Bed, BedType, ReportedBedId } from "../../domain/models/bed"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { StoredBedPosition } from "../../domain/models/fitted"
import { BedKey, Moment, Name, NonBlankText } from "../../domain/models/values"
import { WorkshopItemId } from "../../domain/models/workshop-item"
import { BedRepository, type BedWriteError } from "../../domain/repositories/bed-repository"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { bedPosition } from "../../domain/services/match-fitted"
import { refitOpenBed } from "./refit-open-positions"

export const UpdateBedChanges = Schema.Struct({
	name: Schema.optionalKey(Name),
	bedType: Schema.optionalKey(BedType),
	reportedId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ReportedBedId.annotate({
				description:
					"The plate id the printer reports while this build plate is on it, such as P0101. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
	workshopItemId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			WorkshopItemId.annotate({
				description:
					"The workshop item this build plate is, an id from ListWorkshopItems. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NonBlankText.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
	retiredAt: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Moment.annotate({
				description:
					"When the build plate was retired. A retired build plate leaves the printer and can no longer be fitted. Omit to keep the current state. Pass null to bring the build plate back.",
			}),
		),
	),
})

export const UpdateBedInput = Schema.Struct({
	key: BedKey,
	...UpdateBedChanges.fields,
})
export type UpdateBedInput = typeof UpdateBedInput.Type

const store = (input: UpdateBedInput) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const beds = yield* BedRepository

		yield* fitted.lock()

		const updated = yield* beds.update(input.key, Struct.omit(input, ["key"]))

		if (Option.isNone(updated)) {
			return yield* new BedNotFound({ key: input.key })
		}

		const bed = updated.value
		const stored = bedPosition(yield* fitted.findBed())

		if (Option.isSome(bed.retiredAt) && Option.contains(stored.bedId, bed.id)) {
			yield* fitted.saveBed(
				new StoredBedPosition({ ...stored, bedId: Option.none(), assignment: "auto" }),
			)
		}

		yield* refitOpenBed

		return bed
	})

export const updateBed = (
	input: UpdateBedInput,
): Effect.Effect<Bed, BedWriteError | BedNotFound, BedRepository | FittedRepository | Transactor> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(Effect.withSpan("updateBed", { attributes: { "bed.key": input.key } }))
