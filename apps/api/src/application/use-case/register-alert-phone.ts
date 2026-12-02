import { DateTime, Effect, Option, Schema } from "effect"
import {
	AlertPhone,
	AlertPhoneId,
	PhoneLabel,
	PhoneSubscription,
	PushEndpoint,
	PushKeys,
} from "../../domain/models/alert-phone"
import { AlertsNotSetUp } from "../../domain/models/alerts-not-set-up"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { AlertChannel } from "../../domain/services/alert-channel"
import { IdGenerator } from "../../domain/services/id-generator"

// What a browser hands over when it subscribes, with a name the owner can tell the phone by.
export const RegisterAlertPhoneInput = Schema.Struct({
	endpoint: PushEndpoint,
	keys: PushKeys,
	label: PhoneLabel,
})
export type RegisterAlertPhoneInput = typeof RegisterAlertPhoneInput.Type

export const registerAlertPhone = (input: RegisterAlertPhoneInput) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const phones = yield* AlertPhoneRepository
		const ids = yield* IdGenerator

		if (Option.isNone(channel.publicKey)) return yield* new AlertsNotSetUp()

		const saved = yield* phones.save(
			new PhoneSubscription({
				...input,
				id: AlertPhoneId.make(yield* ids.nextId()),
				createdAt: yield* DateTime.nowAsDate,
			}),
		)

		const { id, label, createdAt } = saved

		return new AlertPhone({ id, label, createdAt })
	})
