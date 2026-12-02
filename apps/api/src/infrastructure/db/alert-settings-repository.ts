import { eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Schema } from "effect"
import { AlertSettings, defaultAlertSettings } from "../../domain/models/alert-settings"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { wrapDbError } from "./query"
import { settingTable } from "./schema"

// The alert settings share the settings table, as one row that holds all of them.
const key = "alerts"

const column = Schema.toCodecJson(AlertSettings)
const decode = Schema.decodeUnknownEffect(column)

// Settings stored before an event existed lack its key, and the event starts at its default.
const withNewEvents = (value: unknown) =>
	typeof value === "object" && value !== null ? { upkeepDue: false, ...value } : value

export const AlertSettingsRepositoryLive = Layer.effect(
	AlertSettingsRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// Settings that cannot be read fall back to the defaults, because the end of a print waits on this read.
		const read = (value: unknown) =>
			decode(withNewEvents(value)).pipe(
				Effect.catch((error) =>
					Effect.logError("The stored alert settings cannot be read", error).pipe(
						Effect.as(defaultAlertSettings),
					),
				),
			)

		const find = () =>
			wrapDbError(db.select().from(settingTable).where(eq(settingTable.key, key))).pipe(
				Effect.flatMap((rows) =>
					Option.match(Arr.head(rows), {
						onNone: () => Effect.succeed(defaultAlertSettings),
						onSome: ({ value }) => read(value),
					}),
				),
			)

		const save = (settings: AlertSettings) =>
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

		return AlertSettingsRepository.of({ find, save })
	}),
)
