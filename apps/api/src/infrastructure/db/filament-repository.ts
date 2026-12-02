import { asc, eq, getColumns, inArray, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Order, Record as Rec, Schema, Struct } from "effect"
import { BedType } from "../../domain/models/bed"
import { Filament, FilamentId, type StudioFilamentId } from "../../domain/models/filament"
import { type FilamentLimits, FilamentLimitsFields } from "../../domain/models/filament-limits"
import { FilamentRecipeFields } from "../../domain/models/filament-recipe"
import { FilamentBedSetting, FilamentNozzleSetting } from "../../domain/models/filament-settings"
import { StoredFilamentTest } from "../../domain/models/filament-test"
import type { FilamentKey } from "../../domain/models/values"
import {
	type FilamentPatch,
	FilamentRepository,
	type NewFilament,
} from "../../domain/repositories/filament-repository"
import { describeTests } from "../../domain/services/filament-tests"
import { rowReaders, wrapDbError } from "./query"
import {
	bedTable,
	filamentBedSettingTable,
	filamentLimitsTable,
	filamentNozzleSettingTable,
	filamentTable,
	filamentTestTable,
	nozzleTable,
} from "./schema"

const filaments = rowReaders(
	Schema.Struct(Struct.omit(Filament.fields, ["nozzleSettings", "bedSettings", "limits", "tests"])),
)
const filamentIds = rowReaders(Schema.Struct({ id: FilamentId }))
const NozzleSettingRow = Schema.Struct({
	filamentId: FilamentId,
	...Struct.omit(FilamentNozzleSetting.fields, ["recipe"]),
	...FilamentRecipeFields.fields,
})
const nozzleSettings = rowReaders(NozzleSettingRow)

// The recipe is kept as columns of the nozzle setting, so a new value is one more column.
const nestRecipe = ({
	filamentId: _filamentId,
	diameterMm,
	slicerPreset,
	nozzleTemperatureC,
	...recipe
}: typeof NozzleSettingRow.Type): FilamentNozzleSetting => ({
	diameterMm,
	slicerPreset,
	nozzleTemperatureC,
	recipe,
})
const bedSettings = rowReaders(
	Schema.Struct({ filamentId: FilamentId, ...FilamentBedSetting.fields }),
)
const limits = rowReaders(Schema.Struct({ filamentId: FilamentId, ...FilamentLimitsFields.fields }))
const tests = rowReaders(Schema.Struct({ filamentId: FilamentId, ...StoredFilamentTest.fields }))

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

				const foundLimits = yield* limits.many(
					db.select().from(filamentLimitsTable).where(inArray(filamentLimitsTable.filamentId, ids)),
				)
				const foundTests = yield* tests.many(
					db
						.select({
							...getColumns(filamentTestTable),
							filamentKey: filamentTable.key,
							nozzleKey: nozzleTable.key,
							nozzleDiameterMm: nozzleTable.diameterMm,
							bedKey: bedTable.key,
							bedType: bedTable.bedType,
						})
						.from(filamentTestTable)
						.innerJoin(filamentTable, eq(filamentTestTable.filamentId, filamentTable.id))
						.innerJoin(nozzleTable, eq(filamentTestTable.nozzleId, nozzleTable.id))
						.innerJoin(bedTable, eq(filamentTestTable.bedId, bedTable.id))
						.where(inArray(filamentTestTable.filamentId, ids)),
				)

				return found.map((filament) => {
					const ofFilament = ({ filamentId }: { readonly filamentId: FilamentId }) =>
						filamentId === filament.id
					const settings = {
						nozzleSettings: nozzles.filter(ofFilament).map(nestRecipe),
						bedSettings: Arr.sort(
							beds.filter(ofFilament).map(Struct.omit(["filamentId"])),
							inBambuStudioOrder,
						),
					}

					return new Filament({
						...filament,
						...settings,
						limits: Option.map(
							Option.fromNullishOr(foundLimits.find(ofFilament)),
							Struct.omit(["filamentId"]),
						),
						tests: describeTests(foundTests.filter(ofFilament), settings),
					})
				})
			})

		const findAll = () => findWhere(undefined)

		const findByKey = (key: FilamentKey) =>
			findWhere(eq(filamentTable.key, key)).pipe(Effect.map(Arr.head))

		const findByStudioId = (studioId: StudioFilamentId) =>
			findWhere(eq(filamentTable.studioId, studioId)).pipe(Effect.map(Arr.head))

		// Drizzle rejects an insert with no rows.
		const insertNozzleSettings = (
			filamentId: FilamentId,
			settings: ReadonlyArray<FilamentNozzleSetting>,
		) =>
			settings.length === 0
				? Effect.void
				: db.insert(filamentNozzleSettingTable).values(
						settings.map(({ recipe, ...setting }) => ({
							...setting,
							...Rec.map(recipe, Option.getOrNull),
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

		const insertLimits = (filamentId: FilamentId, filamentLimits: FilamentLimits) =>
			db.insert(filamentLimitsTable).values({
				...filamentLimits,
				filamentId,
				maxFlowMm3PerS: Option.getOrNull(filamentLimits.maxFlowMm3PerS),
			})

		const insert = (filament: NewFilament) =>
			Effect.gen(function* () {
				const inserted = yield* filamentIds.first(
					db
						.insert(filamentTable)
						.values({
							id: filament.id,
							key: filament.key,
							productLine: filament.productLine,
							studioId: filament.studioId,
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

				if (Option.isSome(filament.limits)) {
					yield* wrapDbError(insertLimits(filament.id, filament.limits.value))
				}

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
							productLine: patch.productLine,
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

				if (patch.limits !== undefined) {
					yield* wrapDbError(
						db.delete(filamentLimitsTable).where(eq(filamentLimitsTable.filamentId, id)),
					)
				}

				if (patch.limits && Option.isSome(patch.limits)) {
					yield* wrapDbError(insertLimits(id, patch.limits.value))
				}

				return yield* findByKey(key)
			})

		return FilamentRepository.of({ findAll, findByKey, findByStudioId, insert, update })
	}),
)
