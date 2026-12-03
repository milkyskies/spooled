import { Schema } from "effect"

export class AlertsNotSetUp extends Schema.TaggedError<AlertsNotSetUp>()("AlertsNotSetUp", {}) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server and restart it"

	override get message() {
		return "Alerts are not set up. The server needs its two VAPID keys."
	}
}
