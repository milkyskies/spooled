import { Effect, Option, Schema } from "effect"
import type { BedNotFound } from "../../domain/models/bed-not-found"
import { BedNotFound as BedNotFoundError } from "../../domain/models/bed-not-found"
import type { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { NozzleNotFound as NozzleNotFoundError } from "../../domain/models/nozzle-not-found"
import {
	IntervalHours,
	UpkeepOwner,
	UpkeepOwnerKind,
	type UpkeepTask,
	UpkeepTaskId,
} from "../../domain/models/upkeep"
import { UpkeepIntervalNeedsSource, UpkeepOwnerMissing } from "../../domain/models/upkeep-errors"
import { BedKey, Name, NonBlankText, NozzleKey } from "../../domain/models/values"
import { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { UpkeepRepository } from "../../domain/repositories/upkeep-repository"
import { IdGenerator } from "../../domain/services/id-generator"

export const CreateUpkeepTaskInput = Schema.Struct({
	name: Name,
	note: Schema.OptionFromOptionalNullOr(NonBlankText),
	ownerKind: UpkeepOwnerKind,
	nozzleKey: Schema.OptionFromOptionalNullOr(NozzleKey),
	bedKey: Schema.OptionFromOptionalNullOr(BedKey),
	intervalHours: Schema.OptionFromOptionalNullOr(IntervalHours),
	intervalSource: Schema.OptionFromOptionalNullOr(
		NonBlankText.annotate({
			description:
				"Where the interval comes from. Required with an interval. spooled ships no intervals, because none is known for the X2D.",
		}),
	),
})
export type CreateUpkeepTaskInput = typeof CreateUpkeepTaskInput.Type

const ownerOf = (input: CreateUpkeepTaskInput) =>
	Effect.gen(function* () {
		switch (input.ownerKind) {
			case "printer":
				return UpkeepOwner.cases.Printer.make({})
			case "nozzle": {
				if (Option.isNone(input.nozzleKey)) {
					return yield* new UpkeepOwnerMissing({ ownerKind: "nozzle" })
				}

				const key = input.nozzleKey.value
				const nozzle = yield* (yield* NozzleRepository).findByKey(key)

				if (Option.isNone(nozzle)) return yield* new NozzleNotFoundError({ key })

				return UpkeepOwner.cases.Nozzle.make({ nozzleId: nozzle.value.id })
			}
			case "bed": {
				if (Option.isNone(input.bedKey)) {
					return yield* new UpkeepOwnerMissing({ ownerKind: "bed" })
				}

				const key = input.bedKey.value
				const bed = yield* (yield* BedRepository).findByKey(key)

				if (Option.isNone(bed)) return yield* new BedNotFoundError({ key })

				return UpkeepOwner.cases.Bed.make({ bedId: bed.value.id })
			}
			default: {
				const exhaustive: never = input.ownerKind

				return exhaustive
			}
		}
	})

export const createUpkeepTask = (
	input: CreateUpkeepTaskInput,
): Effect.Effect<
	UpkeepTask["id"],
	DbError | NozzleNotFound | BedNotFound | UpkeepOwnerMissing | UpkeepIntervalNeedsSource,
	UpkeepRepository | NozzleRepository | BedRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const upkeep = yield* UpkeepRepository
		const ids = yield* IdGenerator

		if (Option.isSome(input.intervalHours) && Option.isNone(input.intervalSource)) {
			return yield* new UpkeepIntervalNeedsSource()
		}

		const owner = yield* ownerOf(input)
		const id = UpkeepTaskId.make(yield* ids.nextId())

		yield* upkeep.insertTask({
			id,
			name: input.name,
			note: input.note,
			owner,
			intervalHours: input.intervalHours,
			intervalSource: input.intervalSource,
		})

		return id
	}).pipe(Effect.withSpan("createUpkeepTask"))
