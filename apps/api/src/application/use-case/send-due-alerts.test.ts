import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Option } from "effect"
import { TestClock } from "effect/testing"
import { AlertDelivery, AlertSubject } from "../../domain/models/alert"
import { AlertPhoneId, PhoneSubscription, PushEndpoint } from "../../domain/models/alert-phone"
import { AlertSettings, defaultAlertSettings } from "../../domain/models/alert-settings"
import { Transactor } from "../../domain/repositories/transactor"
import { PhoneRefused, PushFailed } from "../../domain/services/alert-channel"
import { IdGenerator } from "../../domain/services/id-generator"
import { type AlertStore, makeAlertStore, makeAlertsLive } from "./in-memory-alerts"
import { raiseAlert } from "./raise-alert"
import { sendDueAlerts } from "./send-due-alerts"
import { sendTestAlert } from "./send-test-alert"

const phone = (suffix: string) =>
	new PhoneSubscription({
		id: AlertPhoneId.make(`01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b${suffix}`),
		label: "Phone",
		createdAt: new Date(0),
		endpoint: PushEndpoint.make(`https://push.example.com/send/${suffix}`),
		keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
	})

const first = phone("10")
const second = phone("11")

const storeWith = (...phones: ReadonlyArray<PhoneSubscription>) => {
	const store = makeAlertStore()

	for (const registered of phones) store.phones.set(registered.id, registered)

	return store
}

const testLive = (store: AlertStore, publicKey = Option.some("public-key")) => {
	let nextId = 0

	return Layer.mergeAll(
		makeAlertsLive(store, publicKey),
		Layer.succeed(IdGenerator, {
			nextId: () =>
				Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-${String(++nextId).padStart(12, "0")}`),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
	)
}

const lost = (plate: string) =>
	raiseAlert({
		event: "printerLost",
		key: `lost:${plate}`,
		subject: AlertSubject.cases.PrinterLost.make({ plate: Option.some(plate) }),
	})

const deliveries = (store: AlertStore) => [...store.alerts.values()].map(({ delivery }) => delivery)

// Runs the sender as the server does, and notes the second of every request to the push service.
const sendFor = (store: AlertStore, seconds: number) =>
	Effect.gen(function* () {
		const requests: Array<number> = []

		for (let second = 0; second <= seconds; second += 2) {
			const before = store.sent.length

			yield* sendDueAlerts

			if (store.sent.length > before) requests.push(second)

			yield* TestClock.adjust("2 seconds")
		}

		return requests
	})

const unreachable = () =>
	Effect.fail(new PushFailed({ reason: "the push service could not be reached", retry: true }))

// A time of day in Japan.
const japan = (time: string, day = "01") => new Date(`2026-12-${day}T${time}:00+09:00`).getTime()

const quietNights = new AlertSettings({
	...defaultAlertSettings,
	quietHours: Option.some({ start: "23:00", end: "07:00" }),
})

describe("alerts", () => {
	it.effect("sends an alert to every phone once, however often its cause is reported", () => {
		const store = storeWith(first, second)

		return Effect.gen(function* () {
			yield* lost("clips")
			yield* lost("clips")
			yield* sendFor(store, 60)
			yield* lost("clips")
			yield* sendFor(store, 60)

			expect(store.alerts.size).toBe(1)
			expect(store.sent.map((sent) => sent.phone)).toEqual([first.id, second.id])
			expect(deliveries(store)).toMatchObject([{ _tag: "Sent" }])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("writes nothing while alerts are not set up", () => {
		const store = storeWith(first)

		return Effect.gen(function* () {
			yield* lost("clips")
			yield* sendDueAlerts

			expect(store.alerts.size).toBe(0)
		}).pipe(Effect.provide(testLive(store, Option.none())))
	})

	it.effect("writes nothing for an event that is switched off", () => {
		const store = storeWith(first)
		store.settings = new AlertSettings({ ...defaultAlertSettings, printerLost: false })

		return Effect.gen(function* () {
			yield* lost("clips")

			expect(store.alerts.size).toBe(0)
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("tries again for 15 minutes and then gives up", () => {
		const store = storeWith(first)
		store.answer = unreachable

		return Effect.gen(function* () {
			yield* lost("clips")

			const requests = yield* sendFor(store, 20 * 60)

			expect(requests).toEqual([0, 10, 40, 100, 220, 340, 460, 580, 700, 820, 900])
			expect(deliveries(store)).toMatchObject([{ _tag: "Sent", phones: [{ _tag: "Failed" }] }])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("delivers once the push service answers again, to the phone that missed it", () => {
		const store = storeWith(first, second)
		let down = true
		store.answer = (id) => (down && id === second.id ? unreachable() : Effect.void)

		return Effect.gen(function* () {
			yield* lost("clips")
			yield* sendFor(store, 30)
			down = false
			yield* sendFor(store, 120)

			expect(store.sent.filter((sent) => sent.phone === first.id)).toHaveLength(1)
			expect(deliveries(store)).toMatchObject([
				{ _tag: "Sent", phones: [{ _tag: "Delivered" }, { _tag: "Delivered" }] },
			])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("does not send an alert it first sees more than 15 minutes late", () => {
		const store = storeWith(first)

		return Effect.gen(function* () {
			yield* lost("clips")
			yield* TestClock.adjust("16 minutes")
			yield* sendDueAlerts

			expect(store.sent).toEqual([])
			expect(deliveries(store)).toEqual([AlertDelivery.cases.NotSent.make({ reason: "tooLate" })])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("forgets a phone the push service no longer knows", () => {
		const store = storeWith(first, second)
		store.answer = (id) => (id === first.id ? Effect.fail(new PhoneRefused()) : Effect.void)

		return Effect.gen(function* () {
			yield* lost("clips")
			yield* sendFor(store, 60)

			expect([...store.phones.keys()]).toEqual([second.id])
			expect(store.sent).toHaveLength(2)
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("asks only once when another attempt cannot go differently", () => {
		const store = storeWith(first)
		store.answer = () =>
			Effect.fail(new PushFailed({ reason: "the push service answered 403", retry: false }))

		return Effect.gen(function* () {
			yield* lost("clips")

			expect(yield* sendFor(store, 120)).toEqual([0])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("stops waiting for a push service that does not answer", () => {
		const store = storeWith(first)
		store.answer = () => Effect.never

		return Effect.gen(function* () {
			yield* lost("clips")

			const sending = yield* Effect.forkChild(sendDueAlerts)

			yield* TestClock.adjust("10 seconds")
			yield* Fiber.join(sending)

			expect(deliveries(store)).toMatchObject([
				{ _tag: "Sending", phones: [{ _tag: "Pending", attempts: 1 }] },
			])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("holds alerts through quiet hours and sends them as one summary", () => {
		const store = storeWith(first)
		store.settings = quietNights

		return Effect.gen(function* () {
			yield* TestClock.setTime(japan("23:30"))
			yield* lost("clips")
			yield* sendDueAlerts
			yield* TestClock.setTime(japan("03:00", "02"))
			yield* lost("hooks")
			yield* sendDueAlerts
			yield* TestClock.setTime(japan("06:59", "02"))
			yield* sendDueAlerts

			expect(store.sent).toEqual([])

			yield* TestClock.setTime(japan("07:00", "02"))
			yield* sendDueAlerts
			yield* sendDueAlerts

			expect(store.sent.map((sent) => sent.notification)).toMatchObject([
				{
					title: "While it was quiet: 2 alerts",
					body: "Printer lost during a print\nPrinter lost during a print",
				},
			])
			expect(deliveries(store)).toMatchObject([
				{ _tag: "Summarised" },
				{ _tag: "Summarised" },
				{ _tag: "Sent" },
			])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("sends a test during quiet hours, to the phone that asked for it alone", () => {
		const store = storeWith(first, second)
		store.settings = quietNights

		return Effect.gen(function* () {
			yield* TestClock.setTime(japan("23:30"))
			yield* sendTestAlert(second.id)
			yield* sendDueAlerts

			expect(store.sent.map((sent) => sent.phone)).toEqual([second.id])
		}).pipe(Effect.provide(testLive(store)))
	})
})
