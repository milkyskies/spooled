import { Effect, Option, Schema, Struct } from "effect"
import { StoredNozzlePosition } from "../../domain/models/fitted"
import {
	type Nozzle,
	NozzleDiameterMm,
	NozzleFits,
	NozzleFlow,
	NozzleSerial,
} from "../../domain/models/nozzle"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { Moment, Name, NonBlankText, NozzleKey } from "../../domain/models/values"
import { WorkshopItemId } from "../../domain/models/workshop-item"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import {
	NozzleRepository,
	type NozzleWriteError,
} from "../../domain/repositories/nozzle-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { allNozzlePositions } from "../../domain/services/match-fitted"
import { isFittable } from "../../domain/services/nozzle-side"
import { refitOpenNozzles } from "./refit-open-positions"

export const UpdateNozzleChanges = Schema.Struct({
	name: Schema.optionalKey(Name),
	diameterMm: Schema.optionalKey(NozzleDiameterMm),
	flow: Schema.optionalKey(NozzleFlow),
	material: Schema.optionalKey(
		Name.annotate({
			description: "What the nozzle is made of, in free text, such as Hardened steel.",
		}),
	),
	fits: Schema.optionalKey(NozzleFits),
	serial: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NozzleSerial.annotate({
				description:
					"The serial the printer reports for this nozzle. Two nozzles never share one. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
	workshopItemId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			WorkshopItemId.annotate({
				description:
					"The workshop item this nozzle is, an id from ListWorkshopItems. Omit to keep the current one. Pass null to clear it.",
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
					"When the nozzle was retired. A retired nozzle leaves the printer and can no longer be fitted. Omit to keep the current state. Pass null to bring the nozzle back.",
			}),
		),
	),
})

export const UpdateNozzleInput = Schema.Struct({
	key: NozzleKey,
	...UpdateNozzleChanges.fields,
})
export type UpdateNozzleInput = typeof UpdateNozzleInput.Type

const store = (input: UpdateNozzleInput) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const nozzles = yield* NozzleRepository

		yield* fitted.lock()

		const updated = yield* nozzles.update(input.key, Struct.omit(input, ["key"]))

		if (Option.isNone(updated)) {
			return yield* new NozzleNotFound({ key: input.key })
		}

		const nozzle = updated.value
		const positions = allNozzlePositions(yield* fitted.findNozzles())

		// A nozzle that can no longer be where it is fitted leaves the position.
		yield* fitted.saveNozzles(
			positions.map((stored) =>
				Option.contains(stored.nozzleId, nozzle.id) && !isFittable(nozzle, stored.position)
					? new StoredNozzlePosition({ ...stored, nozzleId: Option.none(), assignment: "auto" })
					: stored,
			),
		)
		yield* refitOpenNozzles

		return nozzle
	})

export const updateNozzle = (
	input: UpdateNozzleInput,
): Effect.Effect<
	Nozzle,
	NozzleWriteError | NozzleNotFound,
	NozzleRepository | FittedRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(Effect.withSpan("updateNozzle", { attributes: { "nozzle.key": input.key } }))
