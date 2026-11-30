import { Effect, Schema } from "effect"
import type { DuplicateNozzleKey } from "../../domain/models/duplicate-nozzle-key"
import {
	type Nozzle,
	NozzleDiameterMm,
	NozzleFits,
	NozzleFlow,
	NozzleId,
	NozzleSerial,
} from "../../domain/models/nozzle"
import { Name, NonBlankText, NozzleKey } from "../../domain/models/values"
import { WorkshopItemId } from "../../domain/models/workshop-item"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import {
	NozzleRepository,
	type NozzleWriteError,
} from "../../domain/repositories/nozzle-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { refitOpenNozzles } from "./refit-open-positions"

export const CreateNozzleInput = Schema.Struct({
	key: NozzleKey.annotate({
		description:
			"The nozzle's lasting short name, lowercase with hyphens, such as left-04-hardened. It cannot be changed later.",
	}),
	name: Name,
	diameterMm: NozzleDiameterMm,
	flow: NozzleFlow,
	material: Name.annotate({
		description: "What the nozzle is made of, in free text, such as Hardened steel.",
	}),
	fits: NozzleFits,
	serial: Schema.OptionFromOptionalNullOr(NozzleSerial),
	workshopItemId: Schema.OptionFromOptionalNullOr(
		WorkshopItemId.annotate({
			description: "The workshop item this nozzle is, an id from ListWorkshopItems.",
		}),
	),
	notes: Schema.OptionFromOptionalNullOr(NonBlankText),
})
export type CreateNozzleInput = typeof CreateNozzleInput.Type

const store = (input: CreateNozzleInput) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const nozzles = yield* NozzleRepository
		const ids = yield* IdGenerator

		yield* fitted.lock()

		const id = NozzleId.make(yield* ids.nextId())
		const nozzle = yield* nozzles.insert({ ...input, id })

		yield* refitOpenNozzles

		return nozzle
	})

export const createNozzle = (
	input: CreateNozzleInput,
): Effect.Effect<
	Nozzle,
	NozzleWriteError | DuplicateNozzleKey,
	NozzleRepository | FittedRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(Effect.withSpan("createNozzle", { attributes: { "nozzle.key": input.key } }))
