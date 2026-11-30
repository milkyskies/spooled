import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { listPlatforms } from "../../application/use-case/list-platforms"
import { setPlatformFee } from "../../application/use-case/set-platform-fee"
import { setPlatformRules } from "../../application/use-case/set-platform-rules"
import { Api } from "./api"

export const PlatformsHandlersLive = HttpApiBuilder.group(Api, "platforms", (handlers) =>
	handlers
		.handle("listPlatforms", () =>
			listPlatforms({}).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("setPlatformFee", ({ params, payload }) =>
			setPlatformFee({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("setPlatformRules", ({ params, payload }) =>
			setPlatformRules({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
