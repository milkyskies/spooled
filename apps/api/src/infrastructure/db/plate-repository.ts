import { and, asc, eq, getColumns, inArray, type SQL } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import { Plate, PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PrintJobOutput } from "../../domain/models/print-job"
import { Slug } from "../../domain/models/values"
import {
	type NewPlate,
	type NewPlateOutput,
	type PlateFilter,
	PlateRepository,
} from "../../domain/repositories/plate-repository"
import { rowReaders, wrapDbError } from "./query"
import { designTable, plateOutputTable, plateTable, productTable } from "./schema"

const plates = rowReaders(Schema.Struct({ ...Plate.fields, designSlug: Slug }))
const plateOutputs = rowReaders(Schema.Struct({ plateId: PlateId, ...PrintJobOutput.fields }))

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

				return found.map(
					(plate) =>
						new PlateRecord({
							...plate,
							outputs: outputs
								.filter((output) => output.plateId === plate.id)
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

		const insert = (plate: NewPlate, outputs: ReadonlyArray<NewPlateOutput>) =>
			wrapDbError(
				Effect.gen(function* () {
					const inserted = yield* db
						.insert(plateTable)
						.values({
							...plate,
							minutes: Option.getOrNull(plate.minutes),
							notes: Option.getOrNull(plate.notes),
						})
						.onConflictDoNothing({ target: [plateTable.designId, plateTable.name] })
						.returning({ id: plateTable.id })

					if (inserted.length === 0) return false

					// Drizzle rejects an insert with no rows.
					if (outputs.length > 0) {
						yield* db
							.insert(plateOutputTable)
							.values(outputs.map((output) => ({ ...output, plateId: plate.id })))
					}

					return true
				}),
			)

		return PlateRepository.of({ findAll, findById, insert })
	}),
)
