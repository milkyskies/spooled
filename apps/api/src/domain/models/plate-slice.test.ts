import { describe, expect, it } from "@effect/vitest"
import { Schema } from "effect"
import { SliceReport } from "./plate-slice"

const accepts = Schema.is(SliceReport)

describe("SliceReport", () => {
	it("takes a current slice with nothing changed, or a stale one that names what changed", () => {
		expect(accepts({ current: true, changed: [] })).toBe(true)
		expect(accepts({ current: false, changed: ["anchor.step"] })).toBe(true)
	})

	it("refuses any other mix", () => {
		expect(accepts({ current: true, changed: ["anchor.step"] })).toBe(false)
		expect(accepts({ current: false, changed: [] })).toBe(false)
		expect(accepts({ current: false, changed: [" "] })).toBe(false)
	})
})
