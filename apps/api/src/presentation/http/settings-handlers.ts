import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getSettings } from "../../application/use-case/get-settings"
import { updateSettings } from "../../application/use-case/update-settings"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const SettingsHandlersLive = HttpApiBuilder.group(Api, "settings", (handlers) =>
	handlers
		.handle("getSettings", () => getSettings({}).pipe(Effect.mapError(httpFailure)))
		.handle("updateSettings", ({ payload }) =>
			updateSettings(payload).pipe(Effect.mapError(httpFailure)),
		),
)
