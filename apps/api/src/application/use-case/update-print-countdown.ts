import { Cause, DateTime, Duration, Effect, Option } from "effect"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { AlertChannel, type PushNotification } from "../../domain/services/alert-channel"
import {
	countdownMessage,
	staleAfterMinutes,
	staleMessage,
} from "../../domain/services/countdown-message"
import { PrinterMonitor } from "../../domain/services/printer-monitor"

// One notification stands for the print. A phone replaces it under this tag, so the lock screen never shows two.
const tag = "print-countdown"

const updateEvery = Duration.minutes(1)

const attemptTimeout = "10 seconds"

// What the phones were last sent, so that a minute without news sends nothing and the end of a print is announced once.
export type CountdownSent = Option.Option<{ readonly at: Date; readonly body: string }>

const sendToPhones = (notification: Omit<PushNotification, "tag">) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const phones = yield* AlertPhoneRepository

		yield* Effect.forEach(
			yield* phones.findAll(),
			(phone) =>
				channel.send(phone, { ...notification, tag }).pipe(
					Effect.timeout(attemptTimeout),
					Effect.catchTag("PhoneRefused", () => phones.remove(phone.id)),
					// A countdown that cannot be sent is replaced by the next one, so it is only logged.
					Effect.catchCauseIf(
						(cause) => !Cause.hasInterrupts(cause),
						() => Effect.logWarning("a countdown could not be sent to a phone"),
					),
				),
			{ concurrency: 4, discard: true },
		)
	})

const ended = {
	title: "Print over",
	body: "The countdown has ended.",
	path: "/",
	kind: "countdownEnded",
} as const

// Keeps the time left of a running print on the phone's lock screen, through the notification that web push can replace. A web app cannot draw a live card or tick a clock, so the server sends the minutes left and the clock time of the end once a minute.
export const updatePrintCountdown = (sent: CountdownSent) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const settings = yield* AlertSettingsRepository
		const monitor = yield* PrinterMonitor
		const now = yield* DateTime.nowAsDate

		if (Option.isNone(channel.publicKey)) return Option.none()

		const reading = yield* monitor.latest
		const { printCountdown } = yield* settings.find()
		const silentFor = Option.match(reading.updatedAt, {
			onNone: () => Number.POSITIVE_INFINITY,
			onSome: (at) => (now.getTime() - at.getTime()) / 60_000,
		})
		const lost = Option.isSome(sent) && silentFor >= staleAfterMinutes
		const message = lost
			? Option.some(staleMessage(reading))
			: countdownMessage(reading, now).pipe(Option.filter(() => printCountdown))

		if (Option.isNone(message)) {
			if (Option.isNone(sent)) return sent

			yield* sendToPhones(ended)

			return Option.none()
		}

		const { title, body, path } = message.value
		const unchanged = Option.exists(sent, (last) => last.body === body)
		const recent = Option.exists(
			sent,
			(last) => now.getTime() - last.at.getTime() < Duration.toMillis(updateEvery),
		)

		if (unchanged || recent) return sent

		yield* sendToPhones({ title, body, path, kind: "countdown" })

		return Option.some({ at: now, body })
	})
