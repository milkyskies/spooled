import { eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Schema } from "effect"
import { defaultReorderSettings, ReorderSettings } from "../../domain/models/reorder"
import { ReorderSettingsRepository } from "../../domain/repositories/reorder-settings-repository"
import { wrapDbError } from "./query"
import { settingTable } from "./schema"

// The reorder settings share the settings table, as one row that holds all of them.
const key = "reorder"

const column = Schema.toCodecJson(ReorderSettings)
const decode = Schema.decodeUnknownEffect(column)

export const ReorderSettingsRepositoryLive = Layer.effect(
	ReorderSettingsRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// Settings that cannot be read fall back to the defaults, so the forecast still loads.
		const read = (value: unknown) =>
			decode(value).pipe(
				Effect.catch((error) =>
					Effect.logError("The stored reorder settings cannot be read", error).pipe(
						Effect.as(defaultReorderSettings),
					),
				),
			)

		const find = () =>
			wrapDbError(db.select().from(settingTable).where(eq(settingTable.key, key))).pipe(
				Effect.flatMap((rows) =>
					Option.match(Arr.head(rows), {
						onNone: () => Effect.succeed(defaultReorderSettings),
						onSome: ({ value }) => read(value),
					}),
				),
			)

		const save = (settings: ReorderSettings) =>
			wrapDbError(
				Schema.encodeEffect(column)(settings).pipe(
					Effect.flatMap((value) =>
						db
							.insert(settingTable)
							.values({ key, value })
							.onConflictDoUpdate({
								target: settingTable.key,
								set: { value, updatedAt: sql`now()` },
							}),
					),
				),
			).pipe(Effect.asVoid)

		return ReorderSettingsRepository.of({ find, save })
	}),
)
