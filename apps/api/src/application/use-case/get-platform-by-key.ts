import { Effect, Option } from "effect"
import type { Platform, PlatformKey } from "../../domain/models/platform"
import { DbError } from "../../domain/repositories/db-error"
import { PlatformRepository } from "../../domain/repositories/platform-repository"

// The migration seeds a row for every platform key, so a missing row is broken data and not a caller's mistake.
export const getPlatformByKey = (
	key: PlatformKey,
): Effect.Effect<Platform, DbError, PlatformRepository> =>
	Effect.gen(function* () {
		const platforms = yield* PlatformRepository
		const found = yield* platforms.findByKey(key)

		if (Option.isNone(found)) {
			return yield* new DbError({ cause: `the platform row "${key}" is missing` })
		}

		return found.value
	}).pipe(Effect.withSpan("getPlatformByKey", { attributes: { "platform.key": key } }))
