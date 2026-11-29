import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getSettings } from "../../application/use-case/get-settings"
import { updateSettings } from "../../application/use-case/update-settings"
import { Api } from "./api"

export const SettingsHandlersLive = HttpApiBuilder.group(Api, "settings", (handlers) =>
	handlers
		.handle("getSettings", () =>
			getSettings({}).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateSettings", ({ payload }) =>
			updateSettings(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
