import { describe, expect, it } from "vitest"
import { QueueEntry } from "@/models/queue-entry"
import { dayWindow, layoutBlocks, layoutPins } from "./day-layout"

const now = new Date(2026, 10, 30, 0, 30)

const entry = (id: string, minutes: number, finish: Date, dueOn?: string, late = false) =>
	new QueueEntry({
		id,
		plateName: id,
		designSlug: undefined,
		label: undefined,
		minutes,
		minutesUnknown: false,
		purpose: "stock",
		orderId: undefined,
		dueOn,
		priority: 0,
		status: "queued",
		notes: undefined,
		estimatedFinishAt: finish,
		late,
		setupChanges: [],
		filamentWarnings: [],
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
		const [block] = layoutBlocks([entry("a", 6 * 60, new Date(2026, 10, 30, 18, 0))], window)

		expect(block?.leftPercent).toBeCloseTo(25)
		expect(block?.widthPercent).toBeCloseTo(12.5)
	})

	it("cuts a block at the end of the window and drops one that starts after it", () => {
		const blocks = layoutBlocks(
			[
				entry("a", 4 * 60, new Date(2026, 11, 2, 2, 0)),
				entry("b", 60, new Date(2026, 11, 2, 3, 0)),
			],
			window,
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
