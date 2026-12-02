import { Effect, Option } from "effect"
import { AlertDelivery } from "../../domain/models/alert"
import { AlertEntry, AlertOverview } from "../../domain/models/alert-entry"
import { AlertPhone } from "../../domain/models/alert-phone"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { AlertChannel } from "../../domain/services/alert-channel"
import { alertMessage } from "../../domain/services/alert-message"
import { describeDelivery } from "../../domain/services/describe-delivery"

const listed = 30

export const getAlertOverview = Effect.gen(function* () {
	const channel = yield* AlertChannel
	const alerts = yield* AlertRepository
	const phones = yield* AlertPhoneRepository
	const settings = yield* AlertSettingsRepository
	const latest = yield* alerts.findLatest(listed)
	const summaryIds = latest.flatMap(({ delivery }) =>
		AlertDelivery.guards.Summarised(delivery) ? [delivery.summaryId] : [],
	)
	const summaries = yield* alerts.findByIds([...new Set(summaryIds)])
	const entries = latest.map(
		({ id, createdAt, subject, delivery }) =>
			new AlertEntry({
				id,
				createdAt,
				...alertMessage(subject),
				...describeDelivery(delivery, (summaryId) =>
					Option.fromUndefinedOr(summaries.find((summary) => summary.id === summaryId)).pipe(
						Option.map((summary) => summary.delivery),
					),
				),
			}),
	)

	return new AlertOverview({
		publicKey: channel.publicKey,
		settings: yield* settings.find(),
		phones: (yield* phones.findAll()).map(
			({ id, label, createdAt }) => new AlertPhone({ id, label, createdAt }),
		),
		alerts: entries,
	})
})
