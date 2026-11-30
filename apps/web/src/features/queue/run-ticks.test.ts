import { describe, expect, it } from "vitest"
import { exampleQueueEntry } from "@/features/queue/example-queue-entry"
import { countTicked, opensTicks, runTicks, withRunChanges } from "@/features/queue/run-ticks"
import { RunChange } from "@/models/queue-entry"

const waiting = exampleQueueEntry({ id: "a" })

const printing = exampleQueueEntry({ id: "b", status: "printing" })

describe("runTicks", () => {
	it("asks about the first layer only once the run is printing", () => {
		expect(runTicks(waiting).map((row) => row.label)).toEqual([
			"Plate washed",
			"Right plate on",
			"Leveling on",
		])
		expect(runTicks(printing).at(-1)?.label).toBe("First layer watched")
	})

	it("counts what is ticked", () => {
		expect(countTicked(exampleQueueEntry({ id: "a", plateWashed: true, levelingOn: true }))).toBe(2)
		expect(countTicked(exampleQueueEntry({ id: "a", firstLayerWatched: true }))).toBe(0)
	})
})

describe("opensTicks", () => {
	it("opens the first run and the one on the printer", () => {
		expect(opensTicks(waiting, 1)).toBe(true)
		expect(opensTicks(waiting, 2)).toBe(false)
		expect(opensTicks(printing, 2)).toBe(true)
	})
})

describe("withRunChanges", () => {
	it("shows unanswered changes at once, and the last one of a field changed twice", () => {
		const shown = withRunChanges(waiting, [
			new RunChange({ plateWashed: true }),
			new RunChange({ levelingOn: true }),
			new RunChange({ plateWashed: false }),
		])

		expect([shown.plateWashed, shown.rightPlateOn, shown.levelingOn]).toEqual([false, false, true])
	})

	it("takes ready to start away before the answer and never gives it", () => {
		const ready = exampleQueueEntry({ id: "a", plateWashed: true, readyToStart: true })

		expect(withRunChanges(ready, [new RunChange({ plateWashed: false })]).readyToStart).toBe(false)
		expect(withRunChanges(ready, [new RunChange({ printAnyway: true })]).readyToStart).toBe(true)
		expect(withRunChanges(waiting, [new RunChange({ levelingOn: true })]).readyToStart).toBe(false)
	})
})
