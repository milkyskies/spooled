import { Effect } from "effect"
import type { AlertPhoneId } from "../../domain/models/alert-phone"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"

export const removeAlertPhone = (id: AlertPhoneId) =>
	Effect.gen(function* () {
		const phones = yield* AlertPhoneRepository

		yield* phones.remove(id)
	})
