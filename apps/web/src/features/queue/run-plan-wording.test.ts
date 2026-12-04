import { describe, expect, it } from "vitest"
import { exampleQueueEntry } from "./example-queue-entry"
import { lateText, pinText } from "./run-plan-wording"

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
})
