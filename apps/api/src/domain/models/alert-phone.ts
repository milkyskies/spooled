import { Schema } from "effect"

export const AlertPhoneId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("AlertPhoneId"))
export type AlertPhoneId = typeof AlertPhoneId.Type

// Push services are reached by a public name. An address written as numbers, a single word or a home network name is refused here, and the address a name resolves to is checked again when the server calls it.
const isPushEndpoint = (value: string) => {
	if (!URL.canParse(value)) return false

	const url = new URL(value)
	const host = url.hostname.replace(/\.$/u, "")
	const labels = host.split(".")

	return (
		url.protocol === "https:" &&
		url.port === "" &&
		url.username === "" &&
		url.password === "" &&
		labels.length > 1 &&
		/[a-z]/u.test(labels.at(-1) ?? "") &&
		!/\.(local|localhost|internal|lan|home\.arpa)$/u.test(host)
	)
}

export const PushEndpoint = Schema.String.check(
	Schema.isMaxLength(2000),
	Schema.makeFilter(isPushEndpoint, { expected: "an https address of a public push service" }),
).pipe(Schema.brand("PushEndpoint"))
export type PushEndpoint = typeof PushEndpoint.Type

// The two keys a browser gives with a subscription. A message can be read only on the device that holds their other half.
export const PushKeys = Schema.Struct({
	p256dh: Schema.String.check(
		Schema.isPattern(/^[A-Za-z0-9_-]{87}=?$/u, { expected: "a 65 byte key in base64url" }),
	),
	auth: Schema.String.check(
		Schema.isPattern(/^[A-Za-z0-9_-]{22}(==)?$/u, { expected: "a 16 byte secret in base64url" }),
	),
})
export type PushKeys = typeof PushKeys.Type

export const PhoneLabel = Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(100))

// A phone as the app shows it. Its address and keys never leave the server again.
export class AlertPhone extends Schema.Class<AlertPhone>("AlertPhone")({
	id: AlertPhoneId,
	label: PhoneLabel,
	createdAt: Schema.Date,
}) {}

export class PhoneSubscription extends AlertPhone.extend<PhoneSubscription>("PhoneSubscription")({
	endpoint: PushEndpoint,
	keys: PushKeys,
}) {}
