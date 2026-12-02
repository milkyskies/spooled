import { Schema } from "effect"

export class AlertsNotSetUp extends Schema.TaggedError<AlertsNotSetUp>()("AlertsNotSetUp", {}) {
	override get message() {
		return "Alerts are not set up. The server needs its two VAPID keys."
	}
}
