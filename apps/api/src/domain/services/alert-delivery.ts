import { Array as Arr, Data, Duration, Option } from "effect"
import {
	type Alert,
	AlertDelivery,
	AlertSubject,
	type NotSentReason,
	PhoneSend,
} from "../models/alert"
import type { AlertPhoneId } from "../models/alert-phone"
import { alertMessage } from "./alert-message"

// An alert is retried for this long after it was ready to go.
export const sendWindow = Duration.minutes(15)

// An attempt planned inside the window still happens when the sender reaches it a little late.
const grace = Duration.minutes(1)

// The wait after each failed attempt. The last one repeats until the window closes.
const waits = [
	Duration.seconds(10),
	Duration.seconds(30),
	Duration.minutes(1),
	Duration.minutes(2),
] as const

export type SendOutcome = Data.TaggedEnum<{
	Delivered: object
	Refused: object
	// retry is false when another attempt cannot go differently.
	Failed: { readonly reason: string; readonly retry: boolean }
}>
export const SendOutcome = Data.taggedEnum<SendOutcome>()

type Circumstances = {
	readonly now: Date
	readonly quiet: boolean
	readonly phones: ReadonlyArray<AlertPhoneId>
}

const after = (at: Date, wait: Duration.Duration) =>
	new Date(at.getTime() + Duration.toMillis(wait))

const settled = (alert: Alert, delivery: AlertDelivery): Alert => ({
	...alert,
	delivery,
	dueAt: Option.none(),
})

const held = (alert: Alert) => settled(alert, AlertDelivery.cases.Held.make({}))

const notSent = (alert: Alert, reason: NotSentReason) =>
	settled(alert, AlertDelivery.cases.NotSent.make({ reason }))

// A test goes to the one phone that asked for it.
const targetsOf = (subject: AlertSubject, phones: ReadonlyArray<AlertPhoneId>) => {
	if (!AlertSubject.guards.Test(subject)) return phones

	return phones.filter((phone) => phone === subject.phoneId)
}

const takeUpWaiting = (alert: Alert, readyAt: Date, { now, quiet, phones }: Circumstances) => {
	const until = after(readyAt, sendWindow)

	if (now > until) return notSent(alert, "tooLate")

	// A test is asked for by the person holding the phone, so quiet hours do not hold it.
	if (quiet && !AlertSubject.guards.Test(alert.subject)) return held(alert)

	const targets = targetsOf(alert.subject, phones)

	if (targets.length === 0) return notSent(alert, "noPhone")

	const pending = targets.map((phoneId) =>
		PhoneSend.cases.Pending.make({ phoneId, attempts: 0, nextAttemptAt: now }),
	)

	return {
		...alert,
		dueAt: Option.some(now),
		delivery: AlertDelivery.cases.Sending.make({ until, phones: pending }),
	}
}

// What becomes of a due alert before anything is sent.
export const takeUp = (alert: Alert, circumstances: Circumstances): Alert =>
	AlertDelivery.match(alert.delivery, {
		Waiting: () =>
			takeUpWaiting(
				alert,
				Option.getOrElse(alert.dueAt, () => alert.createdAt),
				circumstances,
			),
		Sending: () =>
			circumstances.quiet && !AlertSubject.guards.Test(alert.subject) ? held(alert) : alert,
		Held: () => settled(alert, alert.delivery),
		Sent: () => settled(alert, alert.delivery),
		Summarised: () => settled(alert, alert.delivery),
		NotSent: () => settled(alert, alert.delivery),
	})

export const isPending = PhoneSend.guards.Pending

export type PendingSend = Extract<PhoneSend, { _tag: "Pending" }>

// True once an attempt is too late to be worth making, as after the server was down.
export const windowClosed = (until: Date, now: Date) => now > after(until, grace)

export const afterAttempt = (
	send: PendingSend,
	outcome: SendOutcome,
	{ now, until }: { readonly now: Date; readonly until: Date },
): PhoneSend => {
	const { phoneId } = send

	return SendOutcome.$match(outcome, {
		Delivered: () => PhoneSend.cases.Delivered.make({ phoneId }),
		Refused: () => PhoneSend.cases.Refused.make({ phoneId }),
		Failed: ({ reason, retry }) => {
			if (!retry || now >= until) return PhoneSend.cases.Failed.make({ phoneId, reason })

			const attempts = send.attempts + 1
			const wait = waits[Math.min(attempts, waits.length) - 1] ?? waits[0]
			const next = after(now, wait)

			return PhoneSend.cases.Pending.make({
				phoneId,
				attempts,
				nextAttemptAt: next < until ? next : until,
			})
		},
	})
}

// The alert with the phones as they stand after a round of attempts.
export const withSends = (alert: Alert, until: Date, phones: ReadonlyArray<PhoneSend>): Alert => {
	const next = phones
		.filter(isPending)
		.map((send) => send.nextAttemptAt)
		.toSorted((left, right) => left.getTime() - right.getTime())

	return Option.match(Arr.head(next), {
		onNone: () => settled(alert, AlertDelivery.cases.Sent.make({ phones })),
		onSome: (dueAt) => ({
			...alert,
			dueAt: Option.some(dueAt),
			delivery: AlertDelivery.cases.Sending.make({ until, phones }),
		}),
	})
}

// A summary that was itself held gives its lines to the next one.
export const summaryOf = (alerts: ReadonlyArray<Alert>): AlertSubject =>
	AlertSubject.cases.Summary.make({
		alerts: alerts.flatMap(({ subject }) =>
			AlertSubject.guards.Summary(subject) ? subject.alerts : [alertMessage(subject)],
		),
	})
