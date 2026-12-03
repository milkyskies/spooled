import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { listPlatforms } from "../../application/use-case/list-platforms"
import { setPlatformFee } from "../../application/use-case/set-platform-fee"
import { setPlatformRules } from "../../application/use-case/set-platform-rules"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const PlatformsHandlersLive = HttpApiBuilder.group(Api, "platforms", (handlers) =>
	handlers
		.handle("listPlatforms", () => listPlatforms({}).pipe(Effect.mapError(httpFailure)))
		.handle("setPlatformFee", ({ params, payload }) =>
			setPlatformFee({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("setPlatformRules", ({ params, payload }) =>
			setPlatformRules({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		),
)
