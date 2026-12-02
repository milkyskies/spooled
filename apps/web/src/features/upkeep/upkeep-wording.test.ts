import { describe, expect, test } from "vitest"
import { gapText, intervalText, sinceText, stateText } from "@/features/upkeep/upkeep-wording"
import { UpkeepTask } from "@/models/upkeep"

const task = (changes: Partial<ConstructorParameters<typeof UpkeepTask>[0]> = {}) =>
	new UpkeepTask({
		id: "task-1",
		name: "Clean the nozzle",
		note: undefined,
		ownerKind: "printer",
		ownerName: "Printer",
		intervalHours: 10,
		intervalSource: "owner",
		state: "ok",
		minutesSinceDone: 480,
		lastDoneAt: undefined,
		runsWithoutMinutes: 0,
		...changes,
	})

describe("upkeep wording", () => {
	test("a task reads Due at its interval and shows the hours left before", () => {
		expect(stateText(task())).toBe("2 h left")
		expect(stateText(task({ state: "due", minutesSinceDone: 600 }))).toBe("Due")
	})

	test("a task without an interval says so and is never due", () => {
		expect(stateText(task({ state: "noInterval", intervalHours: undefined }))).toBe("No interval")
		expect(intervalText(task({ intervalHours: undefined }))).toBe("Never due: no interval set")
	})

	test("the interval names its source", () => {
		expect(intervalText(task())).toBe("Every 10 h of printing. Source: owner")
	})

	test("hours say what they count from", () => {
		expect(sinceText(task())).toBe("8 h printed since it was added")
		expect(sinceText(task({ lastDoneAt: new Date(0) }))).toBe("8 h printed since last done")
	})

	test("missing minutes are stated as a lower bound", () => {
		expect(gapText(task())).toBeUndefined()
		expect(gapText(task({ runsWithoutMinutes: 2 }))).toBe(
			"2 runs have no minutes, so the hours are at least this",
		)
	})
})
