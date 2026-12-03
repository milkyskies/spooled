import { Effect, Layer, Option, Redacted, Result } from "effect"
import { generateRequestDetails, getVapidHeaders } from "web-push"
import {
	AlertChannel,
	AlertChannelOff,
	PhoneRefused,
	PushFailed,
} from "../../domain/services/alert-channel"
import { VapidConfig, type VapidKeys } from "../config"
import { internet, type PushNetwork, postToPush } from "./push-request"

// A push service keeps an alert this long for a phone that is out of reach.
const secondsToKeep = 24 * 60 * 60

// A push message holds about four thousand bytes, and one character takes up to four of them.
const maxTitle = 150
const maxBody = 600

const failed = (reason: string, retry: boolean) => Effect.fail(new PushFailed({ reason, retry }))

const answered = (status: number): Effect.Effect<void, PhoneRefused | PushFailed> => {
	if (status >= 200 && status < 300) return Effect.void

	if (status === 404 || status === 410) return Effect.fail(new PhoneRefused())

	const mayPass = status === 408 || status === 429 || status >= 500

	return failed(`the push service answered ${status}`, mayPass)
}

// The channel that sends through the push service of each phone's browser.
export const webPushChannel = (keys: VapidKeys, network: PushNetwork) =>
	AlertChannel.of({
		publicKey: Option.some(keys.publicKey),
		send: ({ endpoint, keys: phoneKeys }, { title, body, path, tag, kind }) =>
			Effect.try({
				try: () =>
					generateRequestDetails(
						{ endpoint, keys: phoneKeys },
						JSON.stringify({
							title: title.slice(0, maxTitle),
							body: body.slice(0, maxBody),
							path,
							tag,
							kind,
						}),
						{
							vapidDetails: {
								subject: keys.subject,
								publicKey: keys.publicKey,
								privateKey: Redacted.value(keys.privateKey),
							},
							TTL: secondsToKeep,
							urgency: "high",
						},
					),
				// The cause may quote a key, so it is dropped.
				catch: () => new PushFailed({ reason: "the alert could not be encrypted", retry: false }),
			}).pipe(
				Effect.flatMap((details) =>
					postToPush(
						{ url: new URL(details.endpoint), headers: details.headers, body: details.body },
						network,
					),
				),
				Effect.catchTags({
					PrivateAddress: () => failed("the phone's address is not a public one", false),
					PushUnreachable: () => failed("the push service could not be reached", true),
				}),
				Effect.flatMap(answered),
			),
	})

// True when the keys can sign a request.
// The library refuses keys it cannot sign with by throwing.
const usable = ({ subject, publicKey, privateKey }: VapidKeys) =>
	Result.isSuccess(
		Result.try(() =>
			getVapidHeaders(
				"https://push.example.com",
				subject,
				publicKey,
				Redacted.value(privateKey),
				"aes128gcm",
			),
		),
	)

export const AlertChannelLive = Layer.unwrap(
	Effect.gen(function* () {
		const { publicKey, privateKey, subject } = yield* VapidConfig
		const off = (message: string) => Effect.logInfo(message).pipe(Effect.as(AlertChannelOff))

		if (Option.isNone(publicKey) && Option.isNone(privateKey)) {
			return yield* off("phone alerts off: VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY turn them on")
		}

		const keys = Option.all({ publicKey, privateKey }).pipe(
			Option.map((pair) => ({ ...pair, subject })),
			Option.filter(usable),
		)

		// Alerts that cannot be sent must not stop the rest of the server.
		if (Option.isNone(keys)) {
			yield* Effect.logError(
				"phone alerts off: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY or VAPID_SUBJECT is missing or not valid",
			)

			return AlertChannelOff
		}

		yield* Effect.logInfo("phone alerts on")

		return Layer.succeed(AlertChannel, webPushChannel(keys.value, internet))
	}),
)
