import { asc, eq, getColumns, inArray, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Order, Schema, Struct } from "effect"
import { BedType } from "../../domain/models/bed"
import {
	Filament,
	FilamentBedSetting,
	FilamentId,
	FilamentNozzleSetting,
} from "../../domain/models/filament"
import type { FilamentKey } from "../../domain/models/values"
import {
	type FilamentPatch,
	FilamentRepository,
	type NewFilament,
} from "../../domain/repositories/filament-repository"
import { rowReaders, wrapDbError } from "./query"
import { filamentBedSettingTable, filamentNozzleSettingTable, filamentTable } from "./schema"

const filaments = rowReaders(
	Schema.Struct(Struct.omit(Filament.fields, ["nozzleSettings", "bedSettings"])),
)
const filamentIds = rowReaders(Schema.Struct({ id: FilamentId }))
const nozzleSettings = rowReaders(
	Schema.Struct({ filamentId: FilamentId, ...FilamentNozzleSetting.fields }),
)
const bedSettings = rowReaders(
	Schema.Struct({ filamentId: FilamentId, ...FilamentBedSetting.fields }),
)

const inBambuStudioOrder = Order.mapInput(Order.Number, (setting: FilamentBedSetting) =>
	BedType.literals.indexOf(setting.bedType),
)

export const FilamentRepositoryLive = Layer.effect(
	FilamentRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findWhere = (condition: SQL | undefined) =>
			Effect.gen(function* () {
				const found = yield* filaments.many(
					db
						.select(getColumns(filamentTable))
						.from(filamentTable)
						.where(condition)
						.orderBy(asc(filamentTable.key)),
				)
				const ids = found.map((filament) => filament.id)

				const nozzles = yield* nozzleSettings.many(
					db
						.select()
						.from(filamentNozzleSettingTable)
						.where(inArray(filamentNozzleSettingTable.filamentId, ids))
						.orderBy(asc(filamentNozzleSettingTable.diameterMm)),
				)
				const beds = yield* bedSettings.many(
					db
						.select()
						.from(filamentBedSettingTable)
						.where(inArray(filamentBedSettingTable.filamentId, ids)),
				)

				return found.map(
					(filament) =>
						new Filament({
							...filament,
							nozzleSettings: nozzles
								.filter((setting) => setting.filamentId === filament.id)
								.map(Struct.omit(["filamentId"])),
							bedSettings: Arr.sort(
								beds
									.filter((setting) => setting.filamentId === filament.id)
									.map(Struct.omit(["filamentId"])),
								inBambuStudioOrder,
							),
						}),
				)
			})

		const findAll = () => findWhere(undefined)

		const findByKey = (key: FilamentKey) =>
			findWhere(eq(filamentTable.key, key)).pipe(Effect.map(Arr.head))

		// Drizzle rejects an insert with no rows.
		const insertNozzleSettings = (
			filamentId: FilamentId,
			settings: ReadonlyArray<FilamentNozzleSetting>,
		) =>
			settings.length === 0
				? Effect.void
				: db.insert(filamentNozzleSettingTable).values(
						settings.map((setting) => ({
							...setting,
							filamentId,
							nozzleTemperatureC: Option.getOrNull(setting.nozzleTemperatureC),
						})),
					)

		const insertBedSettings = (
			filamentId: FilamentId,
			settings: ReadonlyArray<FilamentBedSetting>,
		) =>
			settings.length === 0
				? Effect.void
				: db.insert(filamentBedSettingTable).values(
						settings.map((setting) => ({
							...setting,
							filamentId,
							bedTemperatureC: Option.getOrNull(setting.bedTemperatureC),
						})),
					)

		const insert = (filament: NewFilament) =>
			Effect.gen(function* () {
				const inserted = yield* filamentIds.first(
					db
						.insert(filamentTable)
						.values({
							id: filament.id,
							key: filament.key,
							name: filament.name,
							brand: filament.brand,
							material: filament.material,
							colourHex: Option.getOrNull(filament.colourHex),
							diameterMm: filament.diameterMm,
							speckleColourHex: Option.getOrNull(filament.speckleColourHex),
							notes: Option.getOrNull(filament.notes),
						})
						.onConflictDoNothing({ target: filamentTable.key })
						.returning({ id: filamentTable.id }),
				)

				if (Option.isNone(inserted)) return Option.none()

				yield* wrapDbError(insertNozzleSettings(filament.id, filament.nozzleSettings))
				yield* wrapDbError(insertBedSettings(filament.id, filament.bedSettings))

				return yield* findByKey(filament.key)
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (key: FilamentKey, patch: FilamentPatch) =>
			Effect.gen(function* () {
				const updated = yield* filamentIds.first(
					db
						.update(filamentTable)
						.set({
							name: patch.name,
							brand: patch.brand,
							material: patch.material,
							colourHex: patch.colourHex && Option.getOrNull(patch.colourHex),
							diameterMm: patch.diameterMm,
							speckleColourHex: patch.speckleColourHex && Option.getOrNull(patch.speckleColourHex),
							notes: patch.notes && Option.getOrNull(patch.notes),
							updatedAt: sql`now()`,
						})
						.where(eq(filamentTable.key, key))
						.returning({ id: filamentTable.id }),
				)

				if (Option.isNone(updated)) return Option.none()

				const { id } = updated.value

				if (patch.nozzleSettings !== undefined) {
					yield* wrapDbError(
						db
							.delete(filamentNozzleSettingTable)
							.where(eq(filamentNozzleSettingTable.filamentId, id)),
					)
					yield* wrapDbError(insertNozzleSettings(id, patch.nozzleSettings))
				}

				if (patch.bedSettings !== undefined) {
					yield* wrapDbError(
						db.delete(filamentBedSettingTable).where(eq(filamentBedSettingTable.filamentId, id)),
					)
					yield* wrapDbError(insertBedSettings(id, patch.bedSettings))
				}

				return yield* findByKey(key)
			})

		return FilamentRepository.of({ findAll, findByKey, insert, update })
	}),
)
