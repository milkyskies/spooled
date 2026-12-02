import { Cause, DateTime, Effect, Option } from "effect"
import { type Alert, AlertDelivery, PhoneSend } from "../../domain/models/alert"
import type { PhoneSubscription } from "../../domain/models/alert-phone"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { AlertChannel, type PushNotification } from "../../domain/services/alert-channel"
import {
	afterAttempt,
	isPending,
	type PendingSend,
	SendOutcome,
	summaryOf,
	takeUp,
	windowClosed,
	withSends,
} from "../../domain/services/alert-delivery"
import { alertKeys } from "../../domain/services/alert-keys"
import { alertMessage } from "../../domain/services/alert-message"
import { isQuiet } from "../../domain/services/quiet-hours"
import { newAlert } from "./raise-alert"

const attemptTimeout = "10 seconds"

// Alerts, and the phones of one alert, are sent to this many at a time.
const concurrency = 4

// Everything held through quiet hours goes out as one alert.
const releaseHeld = Effect.gen(function* () {
	const alerts = yield* AlertRepository
	const transactor = yield* Transactor
	const held = yield* alerts.findHeld()

	if (held.length === 0) return

	const release = Effect.gen(function* () {
		const summary = yield* newAlert({ key: alertKeys.summary, subject: summaryOf(held) })
		const delivery = AlertDelivery.cases.Summarised.make({ summaryId: summary.id })

		yield* alerts.insert(summary)

		yield* Effect.forEach(
			held,
			({ id }) => alerts.saveDelivery({ id, delivery, dueAt: Option.none() }),
			{ discard: true },
		)
	})

	yield* transactor.run(release)
})

const attempt = (phone: PhoneSubscription, notification: PushNotification) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const phones = yield* AlertPhoneRepository

		return yield* channel.send(phone, notification).pipe(
			Effect.as(SendOutcome.Delivered()),
			Effect.timeoutOrElse({
				duration: attemptTimeout,
				orElse: () =>
					Effect.succeed(
						SendOutcome.Failed({ reason: "the push service did not answer in time", retry: true }),
					),
			}),
			Effect.catchTags({
				PhoneRefused: () => phones.remove(phone.id).pipe(Effect.as(SendOutcome.Refused())),
				PushFailed: ({ reason, retry }) => Effect.succeed(SendOutcome.Failed({ reason, retry })),
			}),
			// A defect may carry the phone's address, so only its occurrence is kept.
			Effect.catchCauseIf(Cause.hasDies, () =>
				Effect.logError("an alert could not be sent").pipe(
					Effect.as(SendOutcome.Failed({ reason: "the alert could not be sent", retry: true })),
				),
			),
		)
	})

type Round = {
	readonly until: Date
	readonly now: Date
	readonly phones: ReadonlyArray<PhoneSubscription>
	readonly notification: PushNotification
}

const sendToPhone = (send: PendingSend, { until, now, phones, notification }: Round) =>
	Effect.gen(function* () {
		const { phoneId } = send

		if (send.nextAttemptAt > now) return send

		if (windowClosed(until, now)) {
			const reason = "spooled could not send it within 15 minutes"

			return PhoneSend.cases.Failed.make({ phoneId, reason })
		}

		const phone = Option.fromUndefinedOr(phones.find(({ id }) => id === phoneId))

		if (Option.isNone(phone)) return PhoneSend.cases.Refused.make({ phoneId })

		const outcome = yield* attempt(phone.value, notification)

		return afterAttempt(send, outcome, { now: yield* DateTime.nowAsDate, until })
	})

type Circumstances = {
	readonly now: Date
	readonly quiet: boolean
	readonly phones: ReadonlyArray<PhoneSubscription>
}

const sendAlert = (alert: Alert, { now, quiet, phones }: Circumstances) =>
	Effect.gen(function* () {
		const alerts = yield* AlertRepository
		const taken = takeUp(alert, { now, quiet, phones: phones.map(({ id }) => id) })

		// What the alert is now meant to do is stored before anything leaves the server.
		if (taken !== alert) yield* alerts.saveDelivery(taken)

		const { delivery } = taken

		if (!AlertDelivery.guards.Sending(delivery)) return

		const notification = { ...alertMessage(taken.subject), tag: taken.id }
		const round = { until: delivery.until, now, phones, notification }
		const sends = yield* Effect.forEach(
			delivery.phones,
			(send) => (isPending(send) ? sendToPhone(send, round) : Effect.succeed(send)),
			{ concurrency },
		)

		yield* alerts.saveDelivery(withSends(taken, delivery.until, sends))
	})

// Sends every alert that is due. Only one call may run at a time.
export const sendDueAlerts = Effect.gen(function* () {
	const channel = yield* AlertChannel
	const alerts = yield* AlertRepository
	const phones = yield* AlertPhoneRepository
	const settings = yield* AlertSettingsRepository

	if (Option.isNone(channel.publicKey)) return

	const now = yield* DateTime.nowAsDate
	const quiet = isQuiet((yield* settings.find()).quietHours, now)

	if (!quiet) yield* releaseHeld

	const due = yield* alerts.findDue(now)

	if (due.length === 0) return

	const registered = yield* phones.findAll()

	yield* Effect.forEach(
		due,
		(alert) =>
			sendAlert(alert, { now, quiet, phones: registered }).pipe(
				// One alert that cannot be sent does not stop the others.
				Effect.catchCauseIf(
					(cause) => !Cause.hasInterrupts(cause),
					(cause) =>
						Effect.logError("could not send an alert", cause).pipe(
							Effect.annotateLogs({ alertId: alert.id }),
						),
				),
			),
		{ concurrency, discard: true },
	)
})
