import { describe, expect, it } from "vitest"
import { AgentWrite } from "@/models/agent-write"
import { countText, subjectText, toolText } from "./write-wording"

const write = (changes: Partial<ConstructorParameters<typeof AgentWrite>[0]>) =>
	new AgentWrite({
		id: "w-1",
		actor: "moss",
		tool: "UpdateListing",
		subjectKind: undefined,
		subjectRef: undefined,
		at: new Date("2026-12-02T01:00:00Z"),
		...changes,
	})

describe("write wording", () => {
	it("spells a tool name as words", () => {
		expect(toolText("UpdateListing")).toBe("Update listing")
		expect(toolText("SaveCompetitorSnapshot")).toBe("Save competitor snapshot")
	})

	it("names the record a write was about, or nothing", () => {
		expect(subjectText(write({ subjectKind: "design", subjectRef: "shrimp-hotel" }))).toBe(
			"design shrimp-hotel",
		)
		expect(subjectText(write({ subjectKind: "printJob", subjectRef: "p-1" }))).toBe("print p-1")
		expect(subjectText(write({ subjectKind: "listing", subjectRef: "x".repeat(36) }))).toBe(
			"listing",
		)
		expect(subjectText(write({}))).toBeUndefined()
	})

	it("counts writes", () => {
		expect(countText(1)).toBe("1 write")
		expect(countText(5)).toBe("5 writes")
	})
})
