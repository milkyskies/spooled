import { describe, expect, it } from "vitest"
import { markOf, printAnywayQuestion, unmetChecks } from "@/features/shared/readiness"
import { type CheckKind, type CheckState, Readiness } from "@/models/readiness"

const readiness = (states: Partial<Record<CheckKind, CheckState>>) => {
	const kinds: ReadonlyArray<CheckKind> = [
		"slice",
		"setup",
		"temperatures",
		"filament",
		"tested",
		"tasks",
	]
	const checks = kinds.map((kind) => ({
		kind,
		state: states[kind] ?? "pass",
		detail: states[kind] && `About ${kind}.`,
	}))

	return new Readiness({ ready: checks.every((check) => check.state === "pass"), checks })
}

const mixed = readiness({ slice: "unknown", temperatures: "fail", tasks: "fail" })

describe("markOf", () => {
	it("tells ready, failed and not known apart, and a failure outweighs what is not known", () => {
		expect(markOf(readiness({}))).toBe("ready")
		expect(markOf(readiness({ slice: "unknown" }))).toBe("unknown")
		expect(markOf(mixed)).toBe("failed")
	})
})

describe("unmetChecks", () => {
	it("leaves out passing checks and lists failures first", () => {
		expect(unmetChecks(mixed).map((check) => check.kind)).toEqual([
			"temperatures",
			"tasks",
			"slice",
		])
		expect(unmetChecks(readiness({}))).toEqual([])
	})
})

describe("printAnywayQuestion", () => {
	it("names the checks in words", () => {
		expect(printAnywayQuestion(mixed)).toBe(
			"Not passed: temperatures, open tasks. Not known: slice. Print it anyway?",
		)
		expect(printAnywayQuestion(readiness({ filament: "fail" }))).toBe(
			"Not passed: filament left. Print it anyway?",
		)
	})
})
