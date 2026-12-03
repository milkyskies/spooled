import { Schema } from "effect"
import { AlertPhoneId } from "./alert-phone"

export class AlertPhoneNotFound extends Schema.TaggedError<AlertPhoneNotFound>()(
	"AlertPhoneNotFound",
	{ id: AlertPhoneId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Register the phone again from its alert settings"

	override get message() {
		return `No phone is registered with the id "${this.id}".`
	}
}
