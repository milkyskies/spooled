import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Duration, Effect, Layer, Option } from "effect"
import { TestClock } from "effect/testing"
import { getAlertOverview } from "../../application/use-case/get-alert-overview"
import { raiseAlert } from "../../application/use-case/raise-alert"
import { registerAlertPhone } from "../../application/use-case/register-alert-phone"
import { removeAlertPhone } from "../../application/use-case/remove-alert-phone"
import { sendDueAlerts } from "../../application/use-case/send-due-alerts"
import { updateAlertSettings } from "../../application/use-case/update-alert-settings"
import { AlertSubject } from "../../domain/models/alert"
import { PushEndpoint } from "../../domain/models/alert-phone"
import { defaultAlertSettings } from "../../domain/models/alert-settings"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { AlertChannel, type PushNotification } from "../../domain/services/alert-channel"
import { emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const sent: Array<PushNotification> = []

const ChannelOn = Layer.succeed(AlertChannel, {
	publicKey: Option.some("public-key"),
	send: (_phone, notification) => Effect.sync(() => void sent.push(notification)),
})

const fresh = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	yield* emptyDatabase
	yield* db.execute(sql`delete from setting where key = 'alerts'`)
	sent.length = 0
})

const lost = (plate: string) =>
	raiseAlert({
		event: "printerLost",
		key: `lost:${plate}`,
		subject: AlertSubject.cases.PrinterLost.make({ plate: Option.some(plate) }),
	})

const register = (label: string) =>
	registerAlertPhone({
		endpoint: PushEndpoint.make("https://push.example.com/send/abc"),
		keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
		label,
	})

// A time of day in Japan.
const japan = (time: string, day = "01") => new Date(`2026-12-${day}T${time}:00+09:00`).getTime()

describe.skipIf(Option.isNone(testDatabaseUrl))("alerts in the database", () => {
	layer(Layer.provideMerge(ChannelOn, TestLive), { concurrent: false })((it) => {
		it.effect("holds one open alert for a key, until the key is closed", () =>
			Effect.gen(function* () {
				yield* fresh
				const alerts = yield* AlertRepository

				yield* lost("clips")
				yield* lost("clips")
				yield* lost("hooks")

				expect(yield* alerts.findLatest(10)).toHaveLength(2)

				yield* alerts.close("lost:", Option.some("lost:hooks"))
				yield* lost("clips")
				yield* lost("hooks")

				expect(yield* alerts.findLatest(10)).toHaveLength(3)

				yield* alerts.close("lost:", Option.none())

				expect(yield* alerts.findOpen("lost:hooks")).toEqual(Option.none())
				expect(yield* alerts.findDue(new Date(60_000))).toHaveLength(3)
			}),
		)

		it.effect("writes no alert when the transaction around it fails", () =>
			Effect.gen(function* () {
				yield* fresh
				const alerts = yield* AlertRepository
				const transactor = yield* Transactor

				yield* Effect.flip(
					transactor.run(lost("clips").pipe(Effect.andThen(Effect.fail("the record failed")))),
				)

				expect(yield* alerts.findLatest(10)).toEqual([])
			}),
		)

		it.effect("changes what a waiting alert says and brings it forward", () =>
			Effect.gen(function* () {
				yield* fresh
				const alerts = yield* AlertRepository

				yield* raiseAlert({
					event: "printerLost",
					key: "lost:clips",
					delay: Duration.seconds(30),
					subject: AlertSubject.cases.PrinterLost.make({ plate: Option.none() }),
				})

				const [waiting] = yield* alerts.findLatest(1)
				const subject = AlertSubject.cases.PrinterLost.make({ plate: Option.some("clips") })

				if (waiting === undefined) return yield* Effect.die("no alert")

				expect(yield* alerts.findDue(new Date(10_000))).toEqual([])

				yield* alerts.saveSubject(waiting.id, subject, new Date(10_000))

				expect(yield* alerts.findDue(new Date(10_000))).toMatchObject([
					{ subject, dueAt: Option.some(new Date(10_000)) },
				])

				yield* alerts.saveDelivery({
					id: waiting.id,
					dueAt: Option.none(),
					delivery: { _tag: "Held" },
				})
				yield* alerts.saveSubject(waiting.id, subject, new Date(20_000))

				// The sender decides the timing of an alert it has taken up.
				expect(yield* alerts.findDue(new Date(60_000))).toEqual([])
				expect(yield* alerts.findHeld()).toMatchObject([{ id: waiting.id }])
			}),
		)

		it.effect("keeps one registration for a phone that registers again", () =>
			Effect.gen(function* () {
				yield* fresh
				const phones = yield* AlertPhoneRepository
				const first = yield* register("Phone")
				const again = yield* register("The same phone")

				expect(again.id).toBe(first.id)
				expect(yield* phones.findAll()).toMatchObject([{ id: first.id, label: "The same phone" }])

				yield* removeAlertPhone(first.id)
				yield* removeAlertPhone(first.id)

				expect(yield* phones.findAll()).toEqual([])
			}),
		)

		it.effect("starts with every event on, and keeps what is changed", () =>
			Effect.gen(function* () {
				yield* fresh
				const settings = yield* AlertSettingsRepository

				expect(yield* settings.find()).toEqual(defaultAlertSettings)

				const quietHours = Option.some({ start: "23:00", end: "07:00" })

				yield* updateAlertSettings({ printerLost: false })
				yield* updateAlertSettings({ quietHours })

				expect(yield* settings.find()).toMatchObject({
					printFinished: true,
					printerLost: false,
					quietHours,
				})

				yield* updateAlertSettings({ quietHours: Option.none() })

				expect(yield* settings.find()).toMatchObject({
					printerLost: false,
					quietHours: Option.none(),
				})
			}),
		)

		it.effect("sends held alerts as one summary and lists what became of each", () =>
			Effect.gen(function* () {
				yield* fresh
				yield* TestClock.setTime(japan("23:30"))
				yield* register("Phone")
				yield* updateAlertSettings({
					quietHours: Option.some({ start: "23:00", end: "07:00" }),
				})
				yield* lost("clips")
				yield* lost("hooks")
				yield* sendDueAlerts

				expect(sent).toEqual([])

				yield* TestClock.setTime(japan("07:00", "02"))
				yield* sendDueAlerts
				yield* sendDueAlerts

				expect(sent).toMatchObject([{ title: "While it was quiet: 2 alerts" }])

				const overview = yield* getAlertOverview

				expect(overview.alerts.map((alert) => alert.status)).toEqual([
					"delivered",
					"delivered",
					"delivered",
				])
				expect(overview.phones).toHaveLength(1)
				expect(JSON.stringify(overview)).not.toContain("push.example.com")
				// A clock of its own, because moving the shared one by years would run every timer of the database client.
			}).pipe(Effect.provide(TestClock.layer())),
		)
	})
})
