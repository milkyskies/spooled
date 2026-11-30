import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicatePlateName } from "../../domain/models/duplicate-plate-name"
import type { FilamentNotFound } from "../../domain/models/filament-not-found"
import type { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import type { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { Slug } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { getDesignBySlug } from "./get-design-by-slug"
import {
	PlateBedTypeInput,
	PlateFilamentsInput,
	PlateMinutesInput,
	PlateNameInput,
	PlateNozzleDiameterInput,
	PlateOutputsInput,
	PlateSliceInput,
} from "./plate-inputs"
import { resolvePlateFilaments } from "./resolve-plate-filaments"
import { resolvePlateOutputs } from "./resolve-plate-outputs"

export const CreatePlateInput = Schema.Struct({
	designSlug: Slug,
	name: PlateNameInput,
	minutes: Schema.OptionFromOptionalNullOr(PlateMinutesInput),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
	nozzleDiameterMm: Schema.OptionFromOptionalNullOr(PlateNozzleDiameterInput),
	bedType: Schema.OptionFromOptionalNullOr(PlateBedTypeInput),
	outputs: PlateOutputsInput,
	filaments: Schema.optionalKey(PlateFilamentsInput),
	slice: Schema.OptionFromOptionalNullOr(PlateSliceInput),
})
export type CreatePlateInput = typeof CreatePlateInput.Type

const storePlate = (input: CreatePlateInput) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const queue = yield* QueueRepository
		const ids = yield* IdGenerator

		yield* queue.lock()

		const design = yield* getDesignBySlug({ slug: input.designSlug })
		const stored = yield* plates.findAll({})

		const outputs = yield* resolvePlateOutputs(input.outputs, stored)
		const filaments = yield* resolvePlateFilaments(input.filaments ?? [])
		const id = PlateId.make(yield* ids.nextId())

		const inserted = yield* plates.insert(
			{
				id,
				designId: design.id,
				name: input.name,
				minutes: input.minutes,
				notes: input.notes,
				nozzleDiameterMm: input.nozzleDiameterMm,
				bedType: input.bedType,
				slice: input.slice,
			},
			outputs,
			filaments,
		)

		if (!inserted) {
			return yield* new DuplicatePlateName({ designSlug: design.slug, name: input.name })
		}

		const plate = yield* plates.findById(id)

		if (Option.isNone(plate)) {
			return yield* new DbError({ cause: "the stored plate could not be read back" })
		}

		return plate.value
	})

export const createPlate = (
	input: CreatePlateInput,
): Effect.Effect<
	PlateRecord,
	| DbError
	| DesignNotFound
	| ProductNotFound
	| FilamentNotFound
	| DuplicatePlateName
	| PlateSetQuantityMismatch,
	| DesignRepository
	| ProductRepository
	| FilamentRepository
	| PlateRepository
	| QueueRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storePlate(input))
	}).pipe(Effect.withSpan("createPlate", { attributes: { "plate.name": input.name } }))
