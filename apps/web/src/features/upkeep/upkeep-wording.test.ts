import { describe, expect, test } from "vitest"
import { stateText } from "@/features/upkeep/upkeep-wording"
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
})
