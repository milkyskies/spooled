import { Option } from "effect"
import { AlertDelivery, PhoneSend } from "../models/alert"
import type { AlertStatus } from "../models/alert-entry"
import type { AlertId } from "../models/alert-id"

export type DeliveryDescription = { readonly status: AlertStatus; readonly note: string }

const described = (status: AlertStatus, note: string): DeliveryDescription => ({ status, note })

const sending = (phones: ReadonlyArray<PhoneSend>) => {
	const failedBefore = phones.some(
		(send) =>
			PhoneSend.guards.Failed(send) || (PhoneSend.guards.Pending(send) && send.attempts > 0),
	)

	return failedBefore
		? described("retrying", "Not delivered yet. Trying again")
		: described("sending", "Sending")
}

const sent = (phones: ReadonlyArray<PhoneSend>) => {
	const delivered = phones.filter(PhoneSend.guards.Delivered).length

	if (delivered === phones.length) return described("delivered", "Delivered")

	if (delivered > 0) {
		return described("partlyDelivered", `Delivered to ${delivered} of ${phones.length} phones`)
	}

	const reason = Option.fromUndefinedOr(phones.find(PhoneSend.guards.Failed)).pipe(
		Option.map((send) => send.reason),
		Option.getOrElse(() => "the phone no longer receives alerts"),
	)

	return described("notDelivered", `Not delivered: ${reason}`)
}

// summaryOf finds the delivery of the summary that carried a held alert.
export const describeDelivery = (
	delivery: AlertDelivery,
	summaryOf: (id: AlertId) => Option.Option<AlertDelivery>,
): DeliveryDescription =>
	AlertDelivery.match(delivery, {
		Waiting: () => described("waiting", "Waiting to be sent"),
		Held: () => described("held", "Held until quiet hours end"),
		Sending: ({ phones }) => sending(phones),
		Sent: ({ phones }) => sent(phones),
		NotSent: ({ reason }) => {
			const why = {
				noPhone: "no phone was registered",
				tooLate: "spooled could not send it within 15 minutes",
			}

			return described("notDelivered", `Not delivered: ${why[reason]}`)
		},
		Summarised: ({ summaryId }) =>
			Option.match(summaryOf(summaryId), {
				onNone: () => described("held", "Sent in a summary"),
				onSome: (summary) => {
					const { status, note } = describeDelivery(summary, () => Option.none())

					return described(status, `In the quiet hours summary. ${note}`)
				},
			}),
	})
