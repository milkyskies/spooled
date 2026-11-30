import { asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { DuplicateNozzleKey } from "../../domain/models/duplicate-nozzle-key"
import { DuplicateNozzleSerial } from "../../domain/models/duplicate-nozzle-serial"
import { Nozzle } from "../../domain/models/nozzle"
import type { NozzleKey } from "../../domain/models/values"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import { DbError } from "../../domain/repositories/db-error"
import {
	type NewNozzle,
	type NozzlePatch,
	NozzleRepository,
	type NozzleWriteError,
} from "../../domain/repositories/nozzle-repository"
import { rowReaders, violatedConstraint } from "./query"
import {
	nozzleKeyConstraint,
	nozzleSerialConstraint,
	nozzleTable,
	nozzleWorkshopItemKey,
} from "./schema"

const nozzles = rowReaders(Nozzle)

// The constraints answer instead of a read before the write, so two writes at the same moment cannot both pass.
const toWriteError =
	(values: NozzlePatch) =>
	(error: DbError): NozzleWriteError => {
		const constraint = violatedConstraint(error)
		const serial = values.serial ?? Option.none()
		const workshopItemId = values.workshopItemId ?? Option.none()

		if (Option.contains(constraint, nozzleSerialConstraint) && Option.isSome(serial)) {
			return new DuplicateNozzleSerial({ serial: serial.value })
		}

		if (Option.contains(constraint, nozzleWorkshopItemKey) && Option.isSome(workshopItemId)) {
			return new WorkshopItemNotFound({ id: workshopItemId.value })
		}

		return error
	}

const toInsertError =
	(nozzle: NewNozzle) =>
	(error: DbError): NozzleWriteError | DuplicateNozzleKey =>
		Option.contains(violatedConstraint(error), nozzleKeyConstraint)
			? new DuplicateNozzleKey({ key: nozzle.key })
			: toWriteError(nozzle)(error)

export const NozzleRepositoryLive = Layer.effect(
	NozzleRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () =>
			nozzles.many(
				db
					.select()
					.from(nozzleTable)
					.orderBy(sql`${nozzleTable.retiredAt} is not null`, asc(nozzleTable.key)),
			)

		const findByKey = (key: NozzleKey) =>
			nozzles.first(db.select().from(nozzleTable).where(eq(nozzleTable.key, key)))

		const insert = (nozzle: NewNozzle) =>
			Effect.gen(function* () {
				const inserted = yield* nozzles
					.first(
						db
							.insert(nozzleTable)
							.values({
								...nozzle,
								serial: Option.getOrNull(nozzle.serial),
								workshopItemId: Option.getOrNull(nozzle.workshopItemId),
								notes: Option.getOrNull(nozzle.notes),
							})
							.returning(),
					)
					.pipe(Effect.mapError(toInsertError(nozzle)))

				if (Option.isNone(inserted)) {
					return yield* new DbError({ cause: "the insert returned no nozzle" })
				}

				return inserted.value
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (key: NozzleKey, patch: NozzlePatch) =>
			nozzles
				.first(
					db
						.update(nozzleTable)
						.set({
							name: patch.name,
							diameterMm: patch.diameterMm,
							flow: patch.flow,
							material: patch.material,
							fits: patch.fits,
							serial: patch.serial && Option.getOrNull(patch.serial),
							workshopItemId: patch.workshopItemId && Option.getOrNull(patch.workshopItemId),
							notes: patch.notes && Option.getOrNull(patch.notes),
							retiredAt: patch.retiredAt && Option.getOrNull(patch.retiredAt),
							updatedAt: sql`now()`,
						})
						.where(eq(nozzleTable.key, key))
						.returning(),
				)
				.pipe(Effect.mapError(toWriteError(patch)))

		return NozzleRepository.of({ findAll, findByKey, insert, update })
	}),
)
