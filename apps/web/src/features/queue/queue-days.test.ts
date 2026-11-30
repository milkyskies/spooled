import { describe, expect, it } from "vitest"
import { QueueEntry } from "@/models/queue-entry"
import { groupByDueDay, prioritiesAfterMove } from "./queue-days"

const entry = (id: string, dueOn: string | undefined, priority = 0) =>
	new QueueEntry({
		id,
		plateName: id,
		designSlug: undefined,
		label: undefined,
		minutes: 60,
		minutesUnknown: false,
		purpose: "stock",
		orderId: undefined,
		dueOn,
		priority,
		status: "queued",
		notes: undefined,
		estimatedFinishAt: new Date(0),
		late: false,
		setupChanges: [],
		filamentWarnings: [],
	})

describe("groupByDueDay", () => {
	it("keeps queue order and starts a new day when the due date changes", () => {
		const days = groupByDueDay([
			entry("a", "2026-11-29"),
			entry("b", "2026-11-29"),
			entry("c", "2026-12-01"),
			entry("d", undefined),
		])

		expect(days.map((day) => [day.dueOn, day.entries.map((item) => item.id)])).toEqual([
			["2026-11-29", ["a", "b"]],
			["2026-12-01", ["c"]],
			[undefined, ["d"]],
		])
	})
})

describe("prioritiesAfterMove", () => {
	it("gives the moved order descending priorities and sends only the changed ones", () => {
		const day = [
			entry("a", "2026-11-29", 2),
			entry("b", "2026-11-29", 1),
			entry("c", "2026-11-29", 0),
		]

		expect(prioritiesAfterMove(day, 2, 0)).toEqual([
			{ id: "c", priority: 2 },
			{ id: "a", priority: 1 },
			{ id: "b", priority: 0 },
		])
	})

	it("changes nothing when an entry is dropped where it was", () => {
		expect(prioritiesAfterMove([entry("a", undefined), entry("b", undefined)], 1, 1)).toEqual([])
	})

	it("lifts entries that all started at the default priority", () => {
		const day = [entry("a", undefined), entry("b", undefined)]

		expect(prioritiesAfterMove(day, 1, 0)).toEqual([{ id: "b", priority: 1 }])
	})
})
