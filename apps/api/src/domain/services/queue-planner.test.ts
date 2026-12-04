import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { ClockTime } from "../models/alert-settings"
import { CalendarDate } from "../models/values"
import { japanMinuteOfDay } from "./japan-date"
import { type PlanPin, type PlanRun, planQueueTimes } from "./queue-planner"

const at = (time: string) => new Date(`${time}+09:00`)

const hours = { start: ClockTime.make("10:30"), end: ClockTime.make("23:30") }

const run = (
	id: string,
	minutes: number,
	fields: { readonly dueOn?: string; readonly pin?: PlanPin } = {},
): PlanRun<string> => ({
	id,
	minutes,
	dueOn: Option.fromUndefinedOr(fields.dueOn).pipe(Option.map((day) => CalendarDate.make(day))),
	pin: Option.fromUndefinedOr(fields.pin),
})

const plan = (
	runs: ReadonlyArray<PlanRun<string>>,
	fields: { readonly now: string; readonly busyUntil?: string },
) =>
	planQueueTimes({
		now: at(fields.now),
		busyUntil: Option.fromUndefinedOr(fields.busyUntil).pipe(Option.map(at)),
		runs,
		hours,
		gapMinutes: 15,
	})

const startOf = (result: ReturnType<typeof plan>, id: string) =>
	result.runs.find((each) => each.id === id)?.startAt

const isInHours = (moment: Date) => {
	const minute = japanMinuteOfDay(moment)

	return minute >= 10 * 60 + 30 && minute <= 23 * 60 + 30
}

describe("planQueueTimes", () => {
	it("never starts six 1 h 35 m runs between 23:30 and 10:30", () => {
		const runs = ["a", "b", "c", "d", "e", "f"].map((id) => run(id, 95))

		const result = plan(runs, { now: "2026-12-04T17:55:00" })

		expect(result.runs.map((each) => each.startAt)).toEqual([
			at("2026-12-04T17:55:00"),
			at("2026-12-04T19:45:00"),
			at("2026-12-04T21:35:00"),
			at("2026-12-04T23:25:00"),
			at("2026-12-05T10:30:00"),
			at("2026-12-05T12:20:00"),
		])
		expect(result.runs.every((each) => isInHours(each.startAt))).toBe(true)
	})

	it("starts the 7 h run last before 23:30 and the short runs before it", () => {
		const runs = [run("long", 420), run("one", 60), run("two", 60), run("three", 60)]

		const result = plan(runs, { now: "2026-12-04T18:00:00" })

		expect(result.runs.map((each) => each.id)).toEqual(["one", "two", "three", "long"])
		expect(startOf(result, "long")).toEqual(at("2026-12-04T21:45:00"))
	})

	it("never pushes runs due tomorrow past their date to give the night to a longer run", () => {
		const runs = [
			run("undated", 780),
			run("small", 120, { dueOn: "2026-12-05" }),
			run("big", 720, { dueOn: "2026-12-05" }),
		]

		const result = plan(runs, { now: "2026-12-04T22:00:00" })

		expect(result.runs.map((each) => each.id)).toEqual(["big", "small", "undated"])
		expect(result.runs.some((each) => each.late)).toBe(false)
	})

	it("gives the night to the run due later when the run due today must finish first", () => {
		const runs = [run("long", 420), run("today", 180, { dueOn: "2026-12-04" })]

		const result = plan(runs, { now: "2026-12-04T18:00:00" })

		expect(result.runs.map((each) => each.id)).toEqual(["today", "long"])
		expect(result.runs.some((each) => each.late)).toBe(false)
	})

	it("holds a run pinned on the strip at 14:00 and shows the wait before it as idle", () => {
		const runs = [
			run("pinned", 120, { pin: { kind: "startAt", notBefore: at("2026-12-04T14:00:00") } }),
			run("one", 60),
			run("two", 60),
			run("five", 300),
		]

		const result = plan(runs, { now: "2026-12-04T10:30:00" })

		expect(startOf(result, "pinned")).toEqual(at("2026-12-04T14:00:00"))
		expect(result.runs.map((each) => each.id)).toEqual(["one", "two", "pinned", "five"])
		expect(result.idle).toEqual([
			{ startAt: at("2026-12-04T13:00:00"), endAt: at("2026-12-04T14:00:00") },
		])
	})

	it("starts a run pinned to a time in the night at 10:30", () => {
		const runs = [
			run("pinned", 60, { pin: { kind: "startAt", notBefore: at("2026-12-05T02:00:00") } }),
		]

		const result = plan(runs, { now: "2026-12-04T12:00:00" })

		expect(startOf(result, "pinned")).toEqual(at("2026-12-05T10:30:00"))
	})

	it("puts a run pinned to a place there and plans the others around it", () => {
		const runs = [
			run("a", 60),
			run("b", 60),
			run("pinned", 300, { pin: { kind: "place", place: 1 } }),
		]

		const result = plan(runs, { now: "2026-12-04T11:00:00" })

		expect(result.runs.map((each) => each.id)[0]).toBe("pinned")
	})

	it("starts the next run at 10:30 after a print that ends at 01:00", () => {
		const result = plan([run("next", 60)], {
			now: "2026-12-04T20:00:00",
			busyUntil: "2026-12-05T01:00:00",
		})

		expect(startOf(result, "next")).toEqual(at("2026-12-05T10:30:00"))
	})

	it("leaves the gap for clearing the plate after the print on the printer", () => {
		const result = plan([run("next", 60)], {
			now: "2026-12-04T12:00:00",
			busyUntil: "2026-12-04T13:00:00",
		})

		expect(startOf(result, "next")).toEqual(at("2026-12-04T13:15:00"))
	})

	it("marks a run late when the hours leave no start that meets its date", () => {
		const result = plan([run("tonight", 180, { dueOn: "2026-12-04" })], {
			now: "2026-12-04T23:00:00",
		})

		expect(result.runs).toEqual([
			{
				id: "tonight",
				startAt: at("2026-12-04T23:00:00"),
				finishAt: at("2026-12-05T02:00:00"),
				late: true,
			},
		])
	})
})
