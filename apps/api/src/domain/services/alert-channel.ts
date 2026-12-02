import { Context, Data, Effect, Layer, Option } from "effect"
import type { AlertMessage } from "../models/alert"
import type { PhoneSubscription } from "../models/alert-phone"

// The push service no longer knows the phone.
export class PhoneRefused extends Data.TaggedError("PhoneRefused")<object> {}

// The reason is shown in the alert list, so it never holds the phone's address or a key. retry is false when another attempt cannot go differently.
export class PushFailed extends Data.TaggedError("PushFailed")<{
	readonly reason: string
	readonly retry: boolean
}> {}

// A phone replaces a notification it already shows under the same tag. A countdown is shown without a sound and stays until the next one replaces it. An ended countdown is taken off the phone as soon as it arrives.
export type PushNotification = AlertMessage & {
	readonly tag: string
	readonly kind?: "countdown" | "countdownEnded"
}

// The way an alert reaches a phone. Another delivery service replaces web push by providing this.
export class AlertChannel extends Context.Service<
	AlertChannel,
	{
		// What a phone needs to subscribe. None when alerts are not set up, and then none are written or sent.
		readonly publicKey: Option.Option<string>
		readonly send: (
			phone: PhoneSubscription,
			notification: PushNotification,
		) => Effect.Effect<void, PhoneRefused | PushFailed>
	}
>()("AlertChannel") {}

export const AlertChannelOff = Layer.succeed(AlertChannel, {
	publicKey: Option.none(),
	send: () => Effect.fail(new PushFailed({ reason: "alerts are not set up", retry: false })),
})
