import { Schema } from "effect"
import { AlertPhoneId } from "./alert-phone"

export class AlertPhoneNotFound extends Schema.TaggedError<AlertPhoneNotFound>()(
	"AlertPhoneNotFound",
	{ id: AlertPhoneId },
) {
	override get message() {
		return `No phone is registered with the id "${this.id}".`
	}
}
