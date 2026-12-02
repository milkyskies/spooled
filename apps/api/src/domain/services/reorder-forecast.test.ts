import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { defaultReorderSettings, ReorderSettings } from "../models/reorder"
import { FilamentKey, Grams, Name, PositiveGrams } from "../models/values"
import { reorderForecast } from "./reorder-forecast"

const white = FilamentKey.make("petg-white")
const filaments = [{ key: white, name: Name.make("PETG white") }]
const now = new Date("2026-06-10T03:00:00Z")

const spool = (remaining: number, status: "sealed" | "open" | "empty" = "open") => ({
	filamentKey: white,
	status,
	remainingGrams: Grams.make(remaining),
})

const use = (day: string, grams: number) => ({
	startedAt: new Date(`${day}T03:00:00Z`),
	filaments: [{ filamentKey: white, grams: PositiveGrams.make(grams) }],
})

const forecast = (
	fields: Partial<Parameters<typeof reorderForecast>[0]> & {
		readonly spools: Parameters<typeof reorderForecast>[0]["spools"]
	},
) =>
	reorderForecast({
		filaments,
		jobs: [],
		queueNeed: new Map(),
		settings: defaultReorderSettings,
		now,
		...fields,
	})

describe("reorderForecast", () => {
	it("shows twenty days for 100 grams used over ten days with 200 left", () => {
		const { rows } = forecast({
			spools: [spool(200)],
			jobs: [use("2026-06-01", 50), use("2026-06-10", 50)],
		})

		expect(rows[0]).toMatchObject({ daysLeft: Option.some(20), gramsPerDay: Option.some(10) })
	})

	it("gives no forecast for runs on one day", () => {
		const { rows } = forecast({
			spools: [spool(200)],
			jobs: [use("2026-06-10", 50), use("2026-06-10", 20)],
		})

		expect(rows[0]).toMatchObject({
			state: "noForecast",
			daysLeft: Option.none(),
			reorderBy: Option.none(),
		})
	})

	it("says out soon when the stock lasts no longer than the delivery", () => {
		const { rows } = forecast({
			spools: [spool(40)],
			jobs: [use("2026-06-01", 50), use("2026-06-10", 50)],
		})

		expect(rows[0]?.state).toBe("outSoon")
	})

	it("says low at or below the reorder point and ok above it", () => {
		const jobs = [use("2026-06-01", 50), use("2026-06-10", 50)]
		// 10 g a day with 5 + 14 days gives a point of 190 g.
		expect(forecast({ spools: [spool(190)], jobs }).rows[0]?.state).toBe("low")
		expect(forecast({ spools: [spool(191)], jobs }).rows[0]?.state).toBe("ok")
	})

	it("counts sealed spools and leaves out empty ones", () => {
		const { rows } = forecast({
			spools: [spool(300, "sealed"), spool(0, "empty"), spool(100)],
			jobs: [use("2026-06-01", 50), use("2026-06-10", 50)],
		})

		expect(rows[0]?.stockGrams).toBe(400)
	})

	it("shows the shortfall of the queue even when the history says plenty of time", () => {
		const { rows } = forecast({
			spools: [spool(1000)],
			jobs: [use("2026-06-01", 5), use("2026-06-10", 5)],
			queueNeed: new Map([[white, 1100]]),
		})

		expect(rows[0]).toMatchObject({ state: "low", queueNeedGrams: 1100, queueShortGrams: 100 })
	})

	it("leaves out a filament the owner stopped watching and lists it apart", () => {
		const result = forecast({
			spools: [spool(50)],
			jobs: [use("2026-06-01", 50), use("2026-06-10", 50)],
			settings: new ReorderSettings({ ...defaultReorderSettings, unwatched: [white] }),
		})

		expect(result.rows).toEqual([])
		expect(result.unwatched).toEqual([{ filamentKey: white, filamentName: "PETG white" }])
	})

	it("leaves out a filament with stock and no use", () => {
		expect(forecast({ spools: [spool(500)] }).rows).toEqual([])
	})
})
