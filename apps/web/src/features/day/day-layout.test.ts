import { describe, expect, it } from "vitest"
import { exampleQueueEntry } from "@/features/queue/example-queue-entry"
import {
	awaySpans,
	dayWindow,
	layoutBlocks,
	layoutPins,
	layoutPrinted,
	recentlyPrinted,
	snapToQuarter,
} from "./day-layout"

const now = new Date(2026, 10, 30, 0, 30)

const entry = (id: string, minutes: number, finish: Date, dueOn?: string, late = false) =>
	exampleQueueEntry({
		id,
		minutes,
		estimatedStartAt: new Date(finish.getTime() - minutes * 60_000),
		estimatedFinishAt: finish,
		dueOn,
		late,
	})

describe("dayWindow", () => {
	it("starts at the top of the current hour and spans 48 hours", () => {
		const window = dayWindow(now)

		expect(window.start).toEqual(new Date(2026, 10, 30, 0, 0))
		expect(window.end).toEqual(new Date(2026, 11, 2, 0, 0))
	})
})

describe("layoutBlocks", () => {
	const window = dayWindow(now)

	it("places a block from its start to its estimated finish", () => {
		const [block] = layoutBlocks([entry("a", 6 * 60, new Date(2026, 10, 30, 18, 0))], window, now)

		expect(block?.leftPercent).toBeCloseTo(25)
		expect(block?.widthPercent).toBeCloseTo(12.5)
		expect(block?.donePercent).toBe(0)
	})

	it("draws the printing plate from its real start, with the part before now done", () => {
		const evening = new Date(2026, 11, 3, 23, 42)
		const printing = exampleQueueEntry({
			id: "rain-cover",
			minutes: 169,
			status: "printing",
			estimatedStartAt: new Date(2026, 11, 3, 21, 32),
			estimatedFinishAt: new Date(2026, 11, 4, 0, 32),
		})
		const next = exampleQueueEntry({
			id: "bell-lever",
			minutes: 60,
			estimatedStartAt: new Date(2026, 11, 4, 0, 32),
			estimatedFinishAt: new Date(2026, 11, 4, 1, 32),
		})
		const window = dayWindow(evening, [printing, next])
		const [drawn, after] = layoutBlocks([printing, next], window, evening)

		expect(window.start).toEqual(new Date(2026, 11, 3, 21, 0))
		expect(window.end).toEqual(new Date(2026, 11, 5, 23, 0))
		expect(drawn?.startsAt).toEqual(new Date(2026, 11, 3, 21, 32))
		expect(drawn?.leftPercent).toBeCloseTo((32 / (50 * 60)) * 100)
		// 130 of the 180 minutes are printed: 2 hours 10 minutes done, 50 minutes left.
		expect(drawn?.donePercent).toBeCloseTo((130 / 180) * 100)
		expect(after?.startsAt).toEqual(new Date(2026, 11, 4, 0, 32))
		expect(after?.donePercent).toBe(0)
	})

	it("cuts a block at the end of the window and drops one that starts after it", () => {
		const blocks = layoutBlocks(
			[
				entry("a", 4 * 60, new Date(2026, 11, 2, 2, 0)),
				entry("b", 60, new Date(2026, 11, 2, 3, 0)),
			],
			window,
			now,
		)

		expect(blocks.map((block) => block.entry.id)).toEqual(["a"])
		expect(blocks[0]?.widthPercent).toBeCloseTo(100 - (46 / 48) * 100)
	})

	it("numbers blocks by queue position", () => {
		const blocks = layoutBlocks(
			[
				entry("a", 60, new Date(2026, 10, 30, 1, 30)),
				entry("b", 60, new Date(2026, 10, 30, 2, 30)),
			],
			window,
			now,
		)

		expect(blocks.map((block) => block.number)).toEqual([1, 2])
	})
})

describe("layoutPins", () => {
	const window = dayWindow(now)

	it("pins a due date at the midnight that ends it, and marks an overdue one", () => {
		const pins = layoutPins(
			[
				entry("a", 60, now, "2026-11-29", true),
				entry("b", 60, now, "2026-11-30"),
				entry("c", 60, now, "2026-12-05"),
			],
			window,
		)

		expect(pins).toEqual([
			{ dueOn: "2026-11-29", leftPercent: 0, overdue: true, late: true },
			{ dueOn: "2026-11-30", leftPercent: 50, overdue: false, late: false },
		])
	})
})

describe("printed runs", () => {
	const morning = new Date(2026, 11, 4, 10, 20)
	const run = (id: string, startedAt: Date, finishedAt: Date) => ({
		id,
		title: id,
		plateId: undefined,
		designSlug: undefined,
		startedAt,
		finishedAt,
		outcome: "success" as const,
	})

	it("reaches the window back to a print that finished in the last six hours", () => {
		const printed = [run("charm", new Date(2026, 11, 4, 7, 10), new Date(2026, 11, 4, 9, 0))]
		const window = dayWindow(morning, [], printed)
		const [block] = layoutPrinted(printed, window)

		expect(window.start).toEqual(new Date(2026, 11, 4, 7, 0))
		expect(block?.leftPercent).toBeCloseTo((10 / (51 * 60)) * 100)
		expect(block?.widthPercent).toBeCloseTo((110 / (51 * 60)) * 100)
	})

	it("reaches back no further than six hours for a long print", () => {
		const printed = [run("tray", new Date(2026, 11, 3, 18, 0), new Date(2026, 11, 4, 8, 0))]
		const window = dayWindow(morning, [], printed)

		expect(window.start).toEqual(new Date(2026, 11, 4, 4, 0))
		expect(layoutPrinted(printed, window)[0]?.leftPercent).toBe(0)
	})

	it("leaves out a print that finished before the last six hours", () => {
		const printed = [run("old", new Date(2026, 11, 4, 1, 0), new Date(2026, 11, 4, 3, 0))]

		expect(recentlyPrinted(printed, morning)).toEqual([])
		expect(dayWindow(morning, [], printed).start).toEqual(new Date(2026, 11, 4, 10, 0))
	})
})

describe("awaySpans", () => {
	it("shades each night from the end of the owner's hours to their start, in Japan time", () => {
		const window = {
			start: new Date("2026-12-04T18:00:00+09:00"),
			end: new Date("2026-12-06T18:00:00+09:00"),
		}

		expect(awaySpans(window, "10:30", "23:30")).toEqual([
			{
				startAt: new Date("2026-12-04T23:30:00+09:00"),
				endAt: new Date("2026-12-05T10:30:00+09:00"),
			},
			{
				startAt: new Date("2026-12-05T23:30:00+09:00"),
				endAt: new Date("2026-12-06T10:30:00+09:00"),
			},
		])
	})

	it("cuts a night that began before the window at its start", () => {
		const window = {
			start: new Date("2026-12-05T02:00:00+09:00"),
			end: new Date("2026-12-05T12:00:00+09:00"),
		}

		expect(awaySpans(window, "10:30", "23:30")).toEqual([
			{
				startAt: new Date("2026-12-05T02:00:00+09:00"),
				endAt: new Date("2026-12-05T10:30:00+09:00"),
			},
		])
	})
})

describe("snapToQuarter", () => {
	it("rounds a drop to the nearest 15 minutes", () => {
		expect(snapToQuarter(new Date("2026-12-04T14:07:00+09:00"))).toEqual(
			new Date("2026-12-04T14:00:00+09:00"),
		)
		expect(snapToQuarter(new Date("2026-12-04T14:08:00+09:00"))).toEqual(
			new Date("2026-12-04T14:15:00+09:00"),
		)
	})
})
