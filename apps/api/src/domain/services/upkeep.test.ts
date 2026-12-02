import { Option } from "effect"
import { describe, expect, test } from "vitest"
import { BedId } from "../models/bed"
import { NozzleId } from "../models/nozzle"
import {
	UpkeepLogEntry,
	UpkeepLogEntryId,
	UpkeepOwner,
	UpkeepTask,
	UpkeepTaskId,
} from "../models/upkeep"
import { crossedInterval, lastDone, minutesSinceDone, ownerMinutes, upkeepState } from "./upkeep"

const uuid = (suffix: number) => `01902d4e-7a1c-7c3f-bf2a-${suffix.toString().padStart(12, "0")}`
const oldNozzle = NozzleId.make(uuid(1))
const newNozzle = NozzleId.make(uuid(2))
const bedId = BedId.make(uuid(3))

const job = (
	minutes: number | undefined,
	fitted: { left?: NozzleId; right?: NozzleId; bed?: BedId } = {},
) => ({
	minutes: Option.fromUndefinedOr(minutes),
	leftNozzleId: Option.fromUndefinedOr(fitted.left),
	rightNozzleId: Option.fromUndefinedOr(fitted.right),
	bedId: Option.fromUndefinedOr(fitted.bed),
})

const task = (intervalHours: number | undefined) =>
	new UpkeepTask({
		id: UpkeepTaskId.make(uuid(10)),
		name: "Clean the nozzle",
		note: Option.none(),
		owner: UpkeepOwner.cases.Printer.make({}),
		intervalHours: Option.fromUndefinedOr(intervalHours),
		intervalSource: Option.fromUndefinedOr(intervalHours === undefined ? undefined : "owner"),
		createdAt: new Date(0),
	})

const done = (minutesAtDone: number, at: number) =>
	new UpkeepLogEntry({
		id: UpkeepLogEntryId.make(uuid(20 + at)),
		taskId: Option.some(UpkeepTaskId.make(uuid(10))),
		taskName: "Clean the nozzle",
		ownerName: "Printer",
		doneAt: new Date(at),
		minutesAtDone,
		comment: Option.none(),
		doneBy: "owner",
	})

describe("ownerMinutes", () => {
	const jobs = [
		job(120, { left: oldNozzle, bed: bedId }),
		job(60, { left: newNozzle, right: oldNozzle }),
		job(30),
		job(undefined, { left: oldNozzle }),
	]

	test("the printer counts every run and its baseline", () => {
		expect(ownerMinutes(UpkeepOwner.cases.Printer.make({}), jobs, 600)).toEqual({
			minutes: 810,
			runsWithoutMinutes: 1,
		})
	})

	test("a nozzle swap splits the hours between the two nozzles", () => {
		const first = ownerMinutes(UpkeepOwner.cases.Nozzle.make({ nozzleId: oldNozzle }), jobs, 600)
		const second = ownerMinutes(UpkeepOwner.cases.Nozzle.make({ nozzleId: newNozzle }), jobs, 600)

		expect(first.minutes).toBe(180)
		expect(second.minutes).toBe(60)
	})

	test("a build plate counts only the runs it was fitted for", () => {
		expect(ownerMinutes(UpkeepOwner.cases.Bed.make({ bedId }), jobs, 600).minutes).toBe(120)
	})
})

describe("upkeepState", () => {
	test("a task is due at exactly its interval and not before", () => {
		expect(upkeepState(task(2), 119)).toBe("ok")
		expect(upkeepState(task(2), 120)).toBe("due")
	})

	test("a task without an interval is never due", () => {
		expect(upkeepState(task(undefined), 10_000_000)).toBe("noInterval")
	})
})

describe("last done", () => {
	test("marking done restarts the hours at zero", () => {
		const entries = [done(300, 1000)]

		expect(minutesSinceDone(300, lastDone(task(5), entries))).toBe(0)
		expect(minutesSinceDone(360, lastDone(task(5), entries))).toBe(60)
	})

	test("deleting the newest entry returns to the earlier one", () => {
		const entries = [done(100, 1000), done(300, 2000)]

		expect(Option.map(lastDone(task(5), entries), (entry) => entry.minutesAtDone)).toEqual(
			Option.some(300),
		)
		expect(
			Option.map(lastDone(task(5), entries.slice(0, 1)), (entry) => entry.minutesAtDone),
		).toEqual(Option.some(100))
	})
})

describe("crossedInterval", () => {
	test("only the print that reaches the interval crosses it", () => {
		expect(crossedInterval(task(2), 120, 30, Option.none())).toBe(true)
		expect(crossedInterval(task(2), 150, 30, Option.none())).toBe(false)
		expect(crossedInterval(task(2), 110, 30, Option.none())).toBe(false)
	})

	test("a print that is not on the owner crosses nothing", () => {
		expect(crossedInterval(task(2), 120, 0, Option.none())).toBe(false)
	})
})
