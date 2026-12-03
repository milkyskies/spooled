import { describe, expect, it } from "vitest"
import type { PrintStart } from "@/models/print-start"
import { isStarting, startWords } from "./run-start-wording"

const start = (overrides: Partial<PrintStart>): PrintStart => ({
	queueEntryId: "run-1",
	plateName: "hook coupon plate",
	state: "preparing",
	error: undefined,
	mismatches: [],
	...overrides,
})

describe("the start of a run on its queue card", () => {
	it("follows the start from Studio to the printer", () => {
		expect(startWords(start({}), "run-1")).toBe("Opening the print in Studio…")
		expect(startWords(start({ state: "starting" }), "run-1")).toBe("Starting")
		expect(startWords(start({ state: "started" }), "run-1")).toBeUndefined()
	})

	it("shows the message of a failed start", () => {
		const error = {
			kind: "NotConfirmed",
			message: "The printer did not start",
			retry: "never",
			fix: undefined,
		} as const

		expect(startWords(start({ state: "failed", error }), "run-1")).toBe("The printer did not start")
	})

	it("says nothing on another run's card", () => {
		expect(startWords(start({}), "run-2")).toBeUndefined()
	})

	it("counts a start as in progress until it settles", () => {
		expect(isStarting(start({ state: "starting" }))).toBe(true)
		expect(isStarting(start({ state: "failed" }))).toBe(false)
		expect(isStarting(null)).toBe(false)
	})
})
