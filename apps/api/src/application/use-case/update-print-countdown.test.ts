import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Option } from "effect"
import { TestClock } from "effect/testing"
import { AlertPhoneId, PhoneSubscription, PushEndpoint } from "../../domain/models/alert-phone"
import { defaultAlertSettings } from "../../domain/models/alert-settings"
import { blankReading, type PrinterReading } from "../../domain/models/live-printer-status"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { type AlertStore, makeAlertStore, makeAlertsLive } from "./in-memory-alerts"
import { type CountdownSent, updatePrintCountdown } from "./update-print-countdown"

const phone = new PhoneSubscription({
	id: AlertPhoneId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
	label: "Phone",
	createdAt: new Date(0),
	endpoint: PushEndpoint.make("https://push.example.com/send/10"),
	keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
})

const storeWithPhone = (printCountdown: boolean) => {
	const store = makeAlertStore()

	store.phones.set(phone.id, phone)
	store.settings = { ...defaultAlertSettings, printCountdown }

	return store
}

const live = (store: AlertStore) => Layer.mergeAll(makeAlertsLive(store), PrinterMonitorLive)

const printing = (minutes: number) =>
	Effect.map(
		DateTime.nowAsDate,
		(updatedAt): PrinterReading => ({
			...blankReading({ connected: true, state: "printing", updatedAt: Option.some(updatedAt) }),
			plate: Option.some("Hook coupons"),
			progressPercent: Option.some(62),
			remainingMinutes: Option.some(minutes),
		}),
	)

const publish = (reading: PrinterReading) =>
	PrinterMonitor.use((monitor) => monitor.publish(reading))

const round = (sent: CountdownSent) => updatePrintCountdown(sent)

describe("the print countdown", () => {
	it.effect("sends the minutes left and the end time, replacing the one before", () => {
		const store = storeWithPhone(true)

		return Effect.gen(function* () {
			// 2026-12-02T07:00:00Z is 16:00 in Japan.
			yield* TestClock.setTime(Date.parse("2026-12-02T07:00:00Z"))
			yield* publish(yield* printing(40))

			const sent = yield* round(Option.none())

			expect(store.sent).toHaveLength(1)
			expect(store.sent[0]?.notification).toMatchObject({
				title: "Hook coupons · 62%",
				body: "40 min left · done at 16:40",
				tag: "print-countdown",
				kind: "countdown",
			})

			yield* TestClock.adjust("20 seconds")
			yield* round(sent)

			expect(store.sent).toHaveLength(1)

			yield* TestClock.adjust("1 minute")
			yield* publish(yield* printing(39))
			yield* round(sent)

			expect(store.sent).toHaveLength(2)
		}).pipe(Effect.provide(live(store)))
	})

	it.effect("sends nothing while the switch is off", () => {
		const store = storeWithPhone(false)

		return Effect.gen(function* () {
			yield* publish(yield* printing(40))
			yield* round(Option.none())

			expect(store.sent).toEqual([])
		}).pipe(Effect.provide(live(store)))
	})

	it.effect("takes the notification away once, when the print is over", () => {
		const store = storeWithPhone(true)

		return Effect.gen(function* () {
			yield* publish(yield* printing(40))

			const sent = yield* round(Option.none())

			yield* publish({ ...(yield* printing(40)), state: "finished" })

			const after = yield* round(sent)

			yield* round(after)

			expect(store.sent.map(({ notification }) => notification.kind)).toEqual([
				"countdown",
				"countdownEnded",
			])
		}).pipe(Effect.provide(live(store)))
	})

	it.effect(
		"says so when the printer has not reported for 3 minutes, instead of counting on",
		() => {
			const store = storeWithPhone(true)

			return Effect.gen(function* () {
				yield* publish(yield* printing(40))

				const sent = yield* round(Option.none())

				yield* TestClock.adjust("4 minutes")
				yield* round(sent)

				expect(store.sent.at(-1)?.notification).toMatchObject({
					title: "Hook coupons · no report",
					kind: "countdown",
				})
			}).pipe(Effect.provide(live(store)))
		},
	)

	it.effect("shows a paused print as paused", () => {
		const store = storeWithPhone(true)

		return Effect.gen(function* () {
			yield* publish({ ...(yield* printing(40)), state: "paused" })
			yield* round(Option.none())

			expect(store.sent[0]?.notification.title).toBe("Hook coupons · paused · 62%")
		}).pipe(Effect.provide(live(store)))
	})
})
