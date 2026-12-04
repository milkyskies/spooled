import { Effect, Layer, Option, Schedule } from "effect"
import { keepFailures } from "../../application/use-case/failure-log"
import { sendDueAlerts } from "../../application/use-case/send-due-alerts"
import { AlertChannel } from "../../domain/services/alert-channel"

// How long a new alert can wait before the sender sees it.
const sendInterval = "2 seconds"

const sending = sendDueAlerts.pipe(
	keepFailures("alerts", "send the alerts"),
	Effect.repeat(Schedule.spaced(sendInterval)),
)

export const AlertSenderLive = Layer.effectDiscard(
	Effect.gen(function* () {
		const channel = yield* AlertChannel

		if (Option.isNone(channel.publicKey)) return

		yield* Effect.forkScoped(sending)
	}),
)
