import { Effect, Option } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import type { AlertPhoneId } from "../../domain/models/alert-phone"
import { AlertPhoneNotFound } from "../../domain/models/alert-phone-not-found"
import { AlertsNotSetUp } from "../../domain/models/alerts-not-set-up"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { AlertChannel } from "../../domain/services/alert-channel"
import { alertKeys } from "../../domain/services/alert-keys"
import { newAlert } from "./raise-alert"

export const sendTestAlert = (phoneId: AlertPhoneId) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const alerts = yield* AlertRepository
		const phones = yield* AlertPhoneRepository

		if (Option.isNone(channel.publicKey)) return yield* new AlertsNotSetUp()

		if (!(yield* phones.findAll()).some(({ id }) => id === phoneId)) {
			return yield* new AlertPhoneNotFound({ id: phoneId })
		}

		yield* alerts.insert(
			yield* newAlert({ key: alertKeys.test, subject: AlertSubject.cases.Test.make({ phoneId }) }),
		)
	})
