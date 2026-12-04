import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { parseFrames, permissionFailure } from "./system-events"

const bun = "/Users/owner/.bun/bin/bun"

describe("osascript's refusals", () => {
	it("names Accessibility and the program to grant it to", () => {
		const failure = permissionFailure(
			"40:44: execution error: System Events got an error: osascript is not allowed assistive access. (-1719)",
			bun,
		)

		expect(Option.map(failure, (error) => [error._tag, error.retry])).toEqual(
			Option.some(["PermissionMissing", "after-fix"]),
		)
		expect(Option.getOrThrow(failure).fix).toContain(
			`Accessibility, click +, press Command-Shift-G, enter ${bun}`,
		)
	})

	it("names Automation for System Events", () => {
		const failure = permissionFailure(
			"execution error: Not authorized to send Apple events to System Events. (-1743)",
			bun,
		)

		expect(Option.getOrThrow(failure).fix).toContain("Automation")
	})

	it("leaves other script errors alone", () => {
		expect(
			permissionFailure('System Events got an error: Can’t get menu bar item "File". (-1728)', bun),
		).toEqual(Option.none())
	})
})

describe("the button frames osascript prints", () => {
	it("reads one frame a line and skips a line that is not four numbers", () => {
		expect(parseFrames("981\t547\t52\t80\n1044.5\t547\t52\t80\nmissing value\n")).toEqual([
			{ x: 981, y: 547, width: 52, height: 80 },
			{ x: 1044.5, y: 547, width: 52, height: 80 },
		])
	})
})
