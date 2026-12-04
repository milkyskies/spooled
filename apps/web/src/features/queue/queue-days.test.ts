import { describe, expect, it } from "vitest"
import { exampleQueueEntry } from "./example-queue-entry"
import { groupByStartDay, pinAfterMove, queueClearsAt } from "./queue-days"

const startingAt = (id: string, moment: string) =>
	exampleQueueEntry({ id, estimatedStartAt: new Date(moment) })

describe("groupByStartDay", () => {
	it("keeps the planned order and starts a new day at midnight in Japan", () => {
		const days = groupByStartDay([
			startingAt("a", "2026-12-04T22:00:00+09:00"),
			startingAt("b", "2026-12-04T23:30:00+09:00"),
			startingAt("c", "2026-12-05T10:30:00+09:00"),
		])

		expect(days.map((day) => [day.startsOn, day.entries.map((item) => item.id)])).toEqual([
			["2026-12-04", ["a", "b"]],
			["2026-12-05", ["c"]],
		])
	})
})

describe("pinAfterMove", () => {
	it("pins the moved run to its place behind the run on the printer", () => {
		const day = [
			exampleQueueEntry({ id: "printing", status: "printing" }),
			exampleQueueEntry({ id: "a" }),
			exampleQueueEntry({ id: "b" }),
		]

		expect(pinAfterMove(day, 0, 2, 1)).toEqual({ id: "b", pin: { kind: "place", place: 1 } })
	})

	it("counts the waiting runs of the earlier days", () => {
		const day = [exampleQueueEntry({ id: "a" }), exampleQueueEntry({ id: "b" })]

		expect(pinAfterMove(day, 4, 0, 1)).toEqual({ id: "a", pin: { kind: "place", place: 6 } })
	})

	it("pins nothing when the run lands where it was", () => {
		expect(pinAfterMove([exampleQueueEntry({ id: "a" })], 0, 0, 0)).toBeUndefined()
	})
})

describe("queueClearsAt", () => {
	it("is the latest finish, though the printing plate sorts last", () => {
		const queued = exampleQueueEntry({
			id: "bell-lever",
			estimatedFinishAt: new Date("2026-12-03T16:32:00Z"),
		})
		const printing = exampleQueueEntry({
			id: "rain-cover",
			status: "printing",
			estimatedFinishAt: new Date("2026-12-03T15:32:00Z"),
		})

		expect(queueClearsAt([queued, printing])).toEqual(new Date("2026-12-03T16:32:00Z"))
		expect(queueClearsAt([])).toBeUndefined()
	})
})
