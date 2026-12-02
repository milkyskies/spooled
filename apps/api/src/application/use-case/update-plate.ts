import { Effect, Option, Schema, Struct } from "effect"
import { DuplicatePlateName } from "../../domain/models/duplicate-plate-name"
import type { FilamentNotFound } from "../../domain/models/filament-not-found"
import type { PlateRecord } from "../../domain/models/plate"
import { PlateHasPrintJobs } from "../../domain/models/plate-has-print-jobs"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import type { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"
import {
	PlateBedTypeInput,
	PlateFilamentsInput,
	PlateMinutesInput,
	PlateNameInput,
	PlateNozzleDiameterInput,
	type PlateOutputLine,
	PlateOutputsInput,
	PlateSliceInput,
} from "./plate-inputs"
import { resolvePlateFilaments } from "./resolve-plate-filaments"
import { resolvePlateOutputs } from "./resolve-plate-outputs"

export const UpdatePlateChanges = Schema.Struct({
	name: Schema.optionalKey(PlateNameInput),
	minutes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			PlateMinutesInput.annotate({
				description:
					"The slicer's estimate for one run, in minutes. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
	nozzleDiameterMm: Schema.optionalKey(
		Schema.OptionFromNullOr(
			PlateNozzleDiameterInput.annotate({
				description:
					"The nozzle diameter in mm the plate was sliced for: 0.2, 0.4, 0.6 or 0.8. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
	bedType: Schema.optionalKey(
		Schema.OptionFromNullOr(
			PlateBedTypeInput.annotate({
				description:
					"The build plate type the plate was sliced for, as Bambu Studio's exact curr_bed_type text. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
	outputs: Schema.optionalKey(
		PlateOutputsInput.annotate({
			description:
				"Replaces the whole list of what one run prints, each SKU once. Refused for a plate that has already been printed. Omit to keep the current list.",
		}),
	),
	filaments: Schema.optionalKey(
		PlateFilamentsInput.annotate({
			description:
				"Replaces the whole list of the slicer's estimated filament for one run, each key once, temperatures included. An empty list clears it. Omit to keep the current list.",
		}),
	),
	slice: Schema.optionalKey(
		PlateSliceInput.annotate({
			description:
				"Replaces the report of whether the finished slice is current, and records when it was received. Omit to keep the stored one.",
		}),
	),
})

export const UpdatePlateInput = Schema.Struct({
	id: PlateId.annotate({ description: "The id of the plate, from ListPlates." }),
	...UpdatePlateChanges.fields,
})
export type UpdatePlateInput = typeof UpdatePlateInput.Type

const listsTheSame = (
	plate: PlateRecord,
	lines: ReadonlyArray<{
		readonly productId: string
		readonly quantity: number
		readonly way: number
	}>,
): boolean =>
	plate.outputs.length === lines.length &&
	plate.outputs.every((output) =>
		lines.some(
			(line) =>
				line.productId === output.productId &&
				line.quantity === output.quantity &&
				line.way === output.way,
		),
	)

// A recorded print splits its cost over what its plate lists now, so a printed plate keeps its list. The lines are compared by product, because a line may name a product by an old SKU.
const changedOutputs = (
	plate: PlateRecord,
	lines: ReadonlyArray<PlateOutputLine>,
	stored: ReadonlyArray<PlateRecord>,
) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const others = stored.filter((other) => other.id !== plate.id)
		const resolved = yield* resolvePlateOutputs(lines, others)

		if (listsTheSame(plate, resolved)) return Option.none()

		if (yield* plates.hasPrintJobs(plate)) {
			return yield* new PlateHasPrintJobs({ id: plate.id, name: plate.name })
		}

		return Option.some(resolved)
	})

const storeChanges = (input: UpdatePlateInput) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const queue = yield* QueueRepository

		yield* queue.lock()

		const found = yield* plates.findById(input.id)

		if (Option.isNone(found)) {
			return yield* new PlateNotFound({ id: input.id })
		}

		const plate = found.value
		const stored = yield* plates.findAll({})
		const nameTaken = stored.some(
			(other) =>
				other.id !== plate.id && other.designId === plate.designId && other.name === input.name,
		)

		if (input.name !== undefined && nameTaken) {
			return yield* new DuplicatePlateName({ designSlug: plate.designSlug, name: input.name })
		}

		const outputs =
			input.outputs === undefined
				? Option.none()
				: yield* changedOutputs(plate, input.outputs, stored)
		const filaments =
			input.filaments === undefined ? undefined : yield* resolvePlateFilaments(input.filaments)

		yield* plates.update(plate.id, {
			...Struct.omit(input, ["id", "outputs", "filaments"]),
			...(Option.isSome(outputs) ? { outputs: outputs.value } : {}),
			...(filaments === undefined ? {} : { filaments }),
		})

		const updated = yield* plates.findById(plate.id)

		if (Option.isNone(updated)) {
			return yield* new DbError({ cause: "the stored plate could not be read back" })
		}

		return updated.value
	})

export const updatePlate = (
	input: UpdatePlateInput,
): Effect.Effect<
	PlateRecord,
	| DbError
	| PlateNotFound
	| ProductNotFound
	| FilamentNotFound
	| DuplicatePlateName
	| PlateSetQuantityMismatch
	| PlateHasPrintJobs,
	ProductRepository | FilamentRepository | PlateRepository | QueueRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storeChanges(input))
	}).pipe(Effect.withSpan("updatePlate", { attributes: { "plate.id": input.id } }))
