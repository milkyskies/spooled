import { Effect, Option, Schema } from "effect"
import type { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PlateInUse } from "../../domain/models/plate-in-use"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"

export const DeletePlateInput = Schema.Struct({
	id: PlateId.annotate({ description: "The id of the plate, from ListPlates." }),
})
export type DeletePlateInput = typeof DeletePlateInput.Type

const removePlate = (id: PlateId) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const queue = yield* QueueRepository

		yield* queue.lock()

		const found = yield* plates.findById(id)

		if (Option.isNone(found)) {
			return yield* new PlateNotFound({ id })
		}

		const plate = found.value

		if (yield* plates.hasPrintJobs(plate)) {
			return yield* new PlateInUse({ id, name: plate.name, usedBy: "print_job" })
		}

		if (yield* plates.hasQueueEntries(id)) {
			return yield* new PlateInUse({ id, name: plate.name, usedBy: "queue_entry" })
		}

		yield* plates.remove(id)

		return plate
	})

export const deletePlate = (
	input: DeletePlateInput,
): Effect.Effect<
	PlateRecord,
	DbError | PlateNotFound | PlateInUse,
	PlateRepository | QueueRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(removePlate(input.id))
	}).pipe(Effect.withSpan("deletePlate", { attributes: { "plate.id": input.id } }))
