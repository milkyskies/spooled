import { Effect, Schema } from "effect"
import { type Bed, BedId, BedType, ReportedBedId } from "../../domain/models/bed"
import type { DuplicateBedKey } from "../../domain/models/duplicate-bed-key"
import { BedKey, Name, NonBlankText } from "../../domain/models/values"
import { WorkshopItemId } from "../../domain/models/workshop-item"
import { BedRepository, type BedWriteError } from "../../domain/repositories/bed-repository"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { refitOpenBed } from "./refit-open-positions"

export const CreateBedInput = Schema.Struct({
	key: BedKey.annotate({
		description:
			"The build plate's lasting short name, lowercase with hyphens, such as textured-pei. It cannot be changed later.",
	}),
	name: Name,
	bedType: BedType,
	reportedId: Schema.OptionFromOptionalNullOr(ReportedBedId),
	workshopItemId: Schema.OptionFromOptionalNullOr(
		WorkshopItemId.annotate({
			description: "The workshop item this build plate is, an id from ListWorkshopItems.",
		}),
	),
	notes: Schema.OptionFromOptionalNullOr(NonBlankText),
})
export type CreateBedInput = typeof CreateBedInput.Type

const store = (input: CreateBedInput) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const beds = yield* BedRepository
		const ids = yield* IdGenerator

		yield* fitted.lock()

		const id = BedId.make(yield* ids.nextId())
		const bed = yield* beds.insert({ ...input, id })

		yield* refitOpenBed

		return bed
	})

export const createBed = (
	input: CreateBedInput,
): Effect.Effect<
	Bed,
	BedWriteError | DuplicateBedKey,
	BedRepository | FittedRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(Effect.withSpan("createBed", { attributes: { "bed.key": input.key } }))
