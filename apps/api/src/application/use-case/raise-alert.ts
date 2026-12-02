import { DateTime, Duration, Effect, Option } from "effect"
import { type Alert, AlertDelivery, type AlertSubject } from "../../domain/models/alert"
import { AlertId } from "../../domain/models/alert-id"
import type { AlertEvent } from "../../domain/models/alert-settings"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { AlertChannel } from "../../domain/services/alert-channel"
import { IdGenerator } from "../../domain/services/id-generator"

export const newAlert = ({
	key,
	subject,
	delay = Duration.zero,
}: {
	readonly key: (id: AlertId) => string
	readonly subject: AlertSubject
	readonly delay?: Duration.Duration | undefined
}) =>
	Effect.gen(function* () {
		const ids = yield* IdGenerator
		const now = yield* DateTime.nowAsDate
		const id = AlertId.make(yield* ids.nextId())

		const alert: Alert = {
			id,
			key: key(id),
			subject,
			createdAt: now,
			dueAt: Option.some(new Date(now.getTime() + Duration.toMillis(delay))),
			delivery: AlertDelivery.cases.Waiting.make({}),
		}

		return alert
	})

// Writes an alert to be sent, unless alerts are not set up, the owner switched the event off or the same thing was already announced. Run it in the transaction that writes the record the alert is about.
export const raiseAlert = ({
	event,
	key,
	subject,
	delay,
}: {
	readonly event: AlertEvent
	readonly key: string
	readonly subject: AlertSubject
	readonly delay?: Duration.Duration
}) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const alerts = yield* AlertRepository
		const settings = yield* AlertSettingsRepository

		if (Option.isNone(channel.publicKey)) return

		if (!(yield* settings.find())[event]) return

		yield* alerts.insert(yield* newAlert({ key: () => key, subject, delay }))
	})
