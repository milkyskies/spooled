import { Effect, Option } from "effect"
import type { NozzlePosition } from "../../domain/models/fitted-position"
import type { PrintSetup } from "../../domain/models/print-setup"
import { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { bedPosition, nozzlePosition } from "../../domain/services/match-fitted"
import { plateIdToLink, serialToLink } from "../../domain/services/printed-codes"
import { refitOpenNozzles } from "./refit-open-positions"

const linkSerial = (position: NozzlePosition) =>
	Effect.gen(function* () {
		const fitted = yield* FittedRepository
		const nozzles = yield* NozzleRepository
		const stored = nozzlePosition(yield* fitted.findNozzles(), position)
		const link = serialToLink(stored, yield* nozzles.findAll())

		return yield* Effect.transposeOption(
			Option.map(link, ({ nozzle, serial }) =>
				// The lock is held and the serial is free, and the patch names no workshop item.
				nozzles.update(nozzle.key, { serial: Option.some(serial) }).pipe(
					Effect.catchTags({
						DuplicateNozzleSerial: (error) => Effect.die(error),
						WorkshopItemNotFound: (error) => Effect.die(error),
					}),
					Effect.as(nozzle.id),
				),
			),
		)
	})

const linkPlateId = Effect.gen(function* () {
	const fitted = yield* FittedRepository
	const beds = yield* BedRepository
	const link = plateIdToLink(bedPosition(yield* fitted.findBed()), yield* beds.findAll())

	return yield* Effect.transposeOption(
		Option.map(link, ({ bed, reportedId }) =>
			beds.update(bed.key, { reportedId: Option.some(reportedId) }).pipe(
				Effect.catchTag("WorkshopItemNotFound", (error) => Effect.die(error)),
				Effect.as(bed.id),
			),
		),
	)
})

// Runs inside one transaction under the fitted lock, so a choice made at the same moment cannot be half seen.
const link = Effect.gen(function* () {
	const fitted = yield* FittedRepository

	yield* fitted.lock()

	const leftNozzleId = yield* linkSerial("left-nozzle")
	const rightNozzleId = yield* linkSerial("right-nozzle")
	const bedId = yield* linkPlateId

	// A serial that now belongs to a nozzle can settle the other position.
	if (Option.isSome(leftNozzleId) || Option.isSome(rightNozzleId)) yield* refitOpenNozzles

	return { leftNozzleId, rightNozzleId, bedId }
})

// Saves what the printer reports on each item the owner chose that has none yet, and returns the items it saved one on.
export const linkPrintedCodes: Effect.Effect<
	PrintSetup,
	DbError,
	FittedRepository | NozzleRepository | BedRepository | Transactor
> = Effect.gen(function* () {
	const transactor = yield* Transactor

	return yield* transactor.run(link)
}).pipe(Effect.withSpan("linkPrintedCodes"))
