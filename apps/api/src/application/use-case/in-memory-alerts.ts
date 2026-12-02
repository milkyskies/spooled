import { Effect, Layer, Option } from "effect"
import { type Alert, AlertDelivery } from "../../domain/models/alert"
import { type AlertPhoneId, PhoneSubscription } from "../../domain/models/alert-phone"
import { type AlertSettings, defaultAlertSettings } from "../../domain/models/alert-settings"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import {
	AlertChannel,
	type PhoneRefused,
	type PushFailed,
	type PushNotification,
} from "../../domain/services/alert-channel"

type StoredAlert = Alert & { readonly closed: boolean }

type Sent = { readonly phone: AlertPhoneId; readonly notification: PushNotification }

const delivers: AlertStore["answer"] = () => Effect.void

// The alert tables and a push service held in memory.
export const makeAlertStore = (): AlertStore => {
	const alerts = new Map<string, StoredAlert>()
	const phones = new Map<AlertPhoneId, PhoneSubscription>()
	const sent: Array<Sent> = []

	return { alerts, phones, sent, settings: defaultAlertSettings, answer: delivers }
}

export type AlertStore = {
	readonly alerts: Map<string, StoredAlert>
	readonly phones: Map<AlertPhoneId, PhoneSubscription>
	readonly sent: Array<Sent>
	settings: AlertSettings
	// What the push service does with each request.
	answer: (phone: AlertPhoneId) => Effect.Effect<void, PhoneRefused | PushFailed>
}

export const makeAlertsLive = (store: AlertStore, publicKey = Option.some("public-key")) => {
	const inOrder = () =>
		[...store.alerts.values()].toSorted(
			(left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
		)

	const change = (id: string, to: (alert: StoredAlert) => StoredAlert) =>
		Effect.sync(() => {
			const alert = store.alerts.get(id)

			if (alert !== undefined) store.alerts.set(id, to(alert))
		})

	const openWith = (key: string) =>
		Option.fromUndefinedOr(inOrder().find((alert) => !alert.closed && alert.key === key))

	return Layer.mergeAll(
		Layer.succeed(AlertRepository, {
			insert: (alert) =>
				Effect.sync(() => {
					if (Option.isNone(openWith(alert.key))) {
						store.alerts.set(alert.id, { ...alert, closed: false })
					}
				}),
			findOpen: (key) => Effect.sync(() => openWith(key)),
			findDue: (now) =>
				Effect.sync(() =>
					inOrder().filter((alert) => Option.exists(alert.dueAt, (dueAt) => dueAt <= now)),
				),
			findHeld: () =>
				Effect.sync(() => inOrder().filter((alert) => AlertDelivery.guards.Held(alert.delivery))),
			findLatest: (limit) => Effect.sync(() => inOrder().toReversed().slice(0, limit)),
			findByIds: (ids) => Effect.sync(() => inOrder().filter(({ id }) => ids.includes(id))),
			saveSubject: (id, subject, readyAt) =>
				change(id, (alert) => ({
					...alert,
					subject,
					dueAt: AlertDelivery.guards.Waiting(alert.delivery) ? Option.some(readyAt) : alert.dueAt,
				})),
			saveDelivery: ({ id, delivery, dueAt }) =>
				change(id, (alert) => ({ ...alert, delivery, dueAt })),
			close: (prefix, except) =>
				Effect.sync(() => {
					for (const [id, alert] of store.alerts) {
						if (!alert.key.startsWith(prefix) || Option.contains(except, alert.key)) continue

						store.alerts.set(id, { ...alert, closed: true })
					}
				}),
		}),
		Layer.succeed(AlertPhoneRepository, {
			save: (phone) =>
				Effect.sync(() => {
					const known = [...store.phones.values()].find(
						({ endpoint }) => endpoint === phone.endpoint,
					)
					const saved = new PhoneSubscription({
						...phone,
						id: known?.id ?? phone.id,
						createdAt: known?.createdAt ?? phone.createdAt,
					})

					store.phones.set(saved.id, saved)

					return saved
				}),
			findAll: () => Effect.sync(() => [...store.phones.values()]),
			remove: (id) => Effect.sync(() => void store.phones.delete(id)),
		}),
		Layer.succeed(AlertSettingsRepository, {
			find: () => Effect.sync(() => store.settings),
			save: (settings) =>
				Effect.sync(() => {
					store.settings = settings
				}),
		}),
		Layer.succeed(AlertChannel, {
			publicKey,
			send: ({ id }, notification) =>
				Effect.suspend(() => {
					store.sent.push({ phone: id, notification })

					return store.answer(id)
				}),
		}),
	)
}
