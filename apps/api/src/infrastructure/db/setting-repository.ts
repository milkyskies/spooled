import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Schema } from "effect"
import { StoredSettings } from "../../domain/models/settings"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { wrapDbError } from "./query"
import { settingTable } from "./schema"

const decodeStored = Schema.decodeUnknownEffect(StoredSettings)

export const SettingRepositoryLive = Layer.effect(
	SettingRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findStored = () =>
			wrapDbError(
				db
					.select()
					.from(settingTable)
					.pipe(
						Effect.flatMap((rows) =>
							decodeStored(Object.fromEntries(rows.map((row) => [row.key, row.value]))),
						),
					),
			)

		const save = (changes: StoredSettings) => {
			const rows = Object.entries(changes).map(([key, value]) => ({ key, value }))

			// Drizzle rejects an insert with no rows.
			if (rows.length === 0) return Effect.void

			return wrapDbError(
				db
					.insert(settingTable)
					.values(rows)
					.onConflictDoUpdate({
						target: settingTable.key,
						set: { value: sql`excluded.value`, updatedAt: sql`now()` },
					})
					.pipe(Effect.asVoid),
			)
		}

		return SettingRepository.of({ findStored, save })
	}),
)
