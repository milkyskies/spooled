import { and, asc, eq, getColumns, inArray, or, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import { Plate, PlateFilament, PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PrintJobOutput } from "../../domain/models/print-job"
import { Slug } from "../../domain/models/values"
import {
	type NewPlate,
	type NewPlateFilament,
	type NewPlateOutput,
	type PlateFilter,
	type PlatePatch,
	PlateRepository,
} from "../../domain/repositories/plate-repository"
import { rowReaders, wrapDbError } from "./query"
import {
	designTable,
	filamentTable,
	plateFilamentTable,
	plateOutputTable,
	plateTable,
	printJobTable,
	productTable,
	queueEntryTable,
} from "./schema"

const plates = rowReaders(Schema.Struct({ ...Plate.fields, designSlug: Slug }))
const plateOutputs = rowReaders(Schema.Struct({ plateId: PlateId, ...PrintJobOutput.fields }))
const plateFilaments = rowReaders(Schema.Struct({ plateId: PlateId, ...PlateFilament.fields }))

export const PlateRepositoryLive = Layer.effect(
	PlateRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findWhere = (condition: SQL | undefined) =>
			Effect.gen(function* () {
				const found = yield* plates.many(
					db
						.select({ ...getColumns(plateTable), designSlug: designTable.slug })
						.from(plateTable)
						.innerJoin(designTable, eq(plateTable.designId, designTable.id))
						.where(condition)
						.orderBy(asc(designTable.slug), asc(plateTable.name)),
				)
				const outputs = yield* plateOutputs.many(
					db
						.select({
							plateId: plateOutputTable.plateId,
							productId: plateOutputTable.productId,
							productSku: productTable.sku,
							quantity: plateOutputTable.quantity,
						})
						.from(plateOutputTable)
						.innerJoin(productTable, eq(plateOutputTable.productId, productTable.id))
						.where(
							inArray(
								plateOutputTable.plateId,
								found.map((plate) => plate.id),
							),
						)
						.orderBy(asc(productTable.sku)),
				)
				const filaments = yield* plateFilaments.many(
					db
						.select({
							plateId: plateFilamentTable.plateId,
							filamentKey: filamentTable.key,
							grams: plateFilamentTable.grams,
						})
						.from(plateFilamentTable)
						.innerJoin(filamentTable, eq(plateFilamentTable.filamentId, filamentTable.id))
						.where(
							inArray(
								plateFilamentTable.plateId,
								found.map((plate) => plate.id),
							),
						)
						.orderBy(asc(filamentTable.key)),
				)

				return found.map(
					(plate) =>
						new PlateRecord({
							...plate,
							outputs: outputs
								.filter((output) => output.plateId === plate.id)
								.map(Struct.omit(["plateId"])),
							filaments: filaments
								.filter((filament) => filament.plateId === plate.id)
								.map(Struct.omit(["plateId"])),
						}),
				)
			})

		const findAll = (filter: PlateFilter) =>
			findWhere(
				and(
					filter.designId && eq(plateTable.designId, filter.designId),
					filter.name === undefined ? undefined : eq(plateTable.name, filter.name),
				),
			)

		const findById = (id: PlateId) =>
			findWhere(eq(plateTable.id, id)).pipe(Effect.map((found) => Option.fromNullishOr(found[0])))

		// Drizzle rejects an insert with no rows.
		const insertOutputs = (plateId: PlateId, outputs: ReadonlyArray<NewPlateOutput>) =>
			outputs.length === 0
				? Effect.void
				: db.insert(plateOutputTable).values(outputs.map((output) => ({ ...output, plateId })))

		const insertFilaments = (plateId: PlateId, filaments: ReadonlyArray<NewPlateFilament>) =>
			filaments.length === 0
				? Effect.void
				: db
						.insert(plateFilamentTable)
						.values(filaments.map((filament) => ({ ...filament, plateId })))

		const insert = (
			plate: NewPlate,
			outputs: ReadonlyArray<NewPlateOutput>,
			filaments: ReadonlyArray<NewPlateFilament>,
		) =>
			wrapDbError(
				Effect.gen(function* () {
					const inserted = yield* db
						.insert(plateTable)
						.values({
							...plate,
							minutes: Option.getOrNull(plate.minutes),
							notes: Option.getOrNull(plate.notes),
							nozzleDiameterMm: Option.getOrNull(plate.nozzleDiameterMm),
							bedType: Option.getOrNull(plate.bedType),
						})
						.onConflictDoNothing({ target: [plateTable.designId, plateTable.name] })
						.returning({ id: plateTable.id })

					if (inserted.length === 0) return false

					yield* insertOutputs(plate.id, outputs)
					yield* insertFilaments(plate.id, filaments)

					return true
				}),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: PlateId, patch: PlatePatch) =>
			wrapDbError(
				Effect.gen(function* () {
					yield* db
						.update(plateTable)
						.set({
							name: patch.name,
							minutes: patch.minutes && Option.getOrNull(patch.minutes),
							notes: patch.notes && Option.getOrNull(patch.notes),
							nozzleDiameterMm: patch.nozzleDiameterMm && Option.getOrNull(patch.nozzleDiameterMm),
							bedType: patch.bedType && Option.getOrNull(patch.bedType),
							outputsChangedAt: patch.outputs && sql`now()`,
							updatedAt: sql`now()`,
						})
						.where(eq(plateTable.id, id))

					if (patch.outputs !== undefined) {
						yield* db.delete(plateOutputTable).where(eq(plateOutputTable.plateId, id))
						yield* insertOutputs(id, patch.outputs)
					}

					if (patch.filaments !== undefined) {
						yield* db.delete(plateFilamentTable).where(eq(plateFilamentTable.plateId, id))
						yield* insertFilaments(id, patch.filaments)
					}
				}),
			)

		const remove = (id: PlateId) =>
			wrapDbError(db.delete(plateTable).where(eq(plateTable.id, id))).pipe(Effect.asVoid)

		const hasPrintJobs = (plate: PlateRecord) =>
			wrapDbError(
				db
					.select({ id: printJobTable.id })
					.from(printJobTable)
					.where(
						or(
							eq(printJobTable.plateId, plate.id),
							and(eq(printJobTable.designId, plate.designId), eq(printJobTable.plate, plate.name)),
						),
					)
					.limit(1),
			).pipe(Effect.map((found) => found.length > 0))

		const hasQueueEntries = (id: PlateId) =>
			wrapDbError(
				db
					.select({ id: queueEntryTable.id })
					.from(queueEntryTable)
					.where(eq(queueEntryTable.plateId, id))
					.limit(1),
			).pipe(Effect.map((found) => found.length > 0))

		return PlateRepository.of({
			findAll,
			findById,
			insert,
			update,
			remove,
			hasPrintJobs,
			hasQueueEntries,
		})
	}),
)
