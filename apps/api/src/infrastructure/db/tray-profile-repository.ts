import { and, eq, isNull, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { TrayProfile } from "../../domain/models/tray-profile"
import {
	type NewTrayProfile,
	type TrayProfileKey,
	TrayProfileRepository,
} from "../../domain/repositories/tray-profile-repository"
import { rowReaders, wrapDbError } from "./query"
import { trayProfileTable } from "./schema"

const profiles = rowReaders(TrayProfile)

export const TrayProfileRepositoryLive = Layer.effect(
	TrayProfileRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const find = ({ presetId, material, colourHex }: TrayProfileKey) =>
			profiles.first(
				db
					.select()
					.from(trayProfileTable)
					.where(
						and(
							Option.match(presetId, {
								onNone: () => isNull(trayProfileTable.presetId),
								onSome: (id) => eq(trayProfileTable.presetId, id),
							}),
							eq(trayProfileTable.material, material),
							eq(trayProfileTable.colourHex, colourHex),
						),
					),
			)

		const save = (profile: NewTrayProfile) =>
			wrapDbError(
				db
					.insert(trayProfileTable)
					.values({ ...profile, presetId: Option.getOrNull(profile.presetId) })
					.onConflictDoUpdate({
						target: [
							trayProfileTable.presetId,
							trayProfileTable.material,
							trayProfileTable.colourHex,
						],
						set: { filamentId: profile.filamentId, updatedAt: sql`now()` },
					}),
			).pipe(Effect.asVoid)

		return TrayProfileRepository.of({ find, save })
	}),
)
