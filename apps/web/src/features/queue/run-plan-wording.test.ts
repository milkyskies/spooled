import { describe, expect, it } from "vitest"
import { exampleQueueEntry } from "./example-queue-entry"
import { lateText, pinText, rowClock } from "./run-plan-wording"

describe("run plan wording", () => {
	it("names the order a late run is for", () => {
		expect(lateText(exampleQueueEntry({ id: "a", late: true, orderNumber: "1234" }))).toBe(
			"Late for order 1234",
		)
		expect(lateText(exampleQueueEntry({ id: "a", late: true }))).toBe("Late")
	})

	it("says where a run is pinned", () => {
		expect(pinText({ kind: "place", place: 2 })).toBe("Pinned to place 2")
	})

	it("marks a finish on the next day in a row", () => {
		const entry = exampleQueueEntry({
			id: "a",
			estimatedStartAt: new Date(2026, 11, 4, 22, 24),
			estimatedFinishAt: new Date(2026, 11, 5, 5, 24),
		})

		expect(rowClock(entry)).toEqual({ start: "22:24", finish: "05:24 +1" })
	})
})
