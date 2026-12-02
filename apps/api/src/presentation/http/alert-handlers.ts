import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getAlertOverview } from "../../application/use-case/get-alert-overview"
import { registerAlertPhone } from "../../application/use-case/register-alert-phone"
import { removeAlertPhone } from "../../application/use-case/remove-alert-phone"
import { sendTestAlert } from "../../application/use-case/send-test-alert"
import { updateAlertSettings } from "../../application/use-case/update-alert-settings"
import { Api } from "./api"

export const AlertsHandlersLive = HttpApiBuilder.group(Api, "alerts", (handlers) =>
	handlers
		.handle("getAlertOverview", () =>
			getAlertOverview.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateAlertSettings", ({ payload }) =>
			updateAlertSettings(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("registerAlertPhone", ({ payload }) =>
			registerAlertPhone(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("removeAlertPhone", ({ params }) =>
			removeAlertPhone(params.id).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("sendTestAlert", ({ params }) =>
			sendTestAlert(params.id).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
