import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { failureReasonOf } from "./failure-reason"

const shift = { code: "0500-8099", text: Option.some("AI detected potential print shift.") }
const unknown = { code: "0700-8001", text: Option.none() }

describe("failureReasonOf", () => {
	it("is empty for a finished print, whatever was listed", () => {
		expect(failureReasonOf("success", [shift])).toEqual(Option.none())
	})

	it("is empty for a failure with no fault", () => {
		expect(failureReasonOf("failed", [])).toEqual(Option.none())
	})

	it("puts the sentence before the code", () => {
		expect(failureReasonOf("failed", [shift])).toEqual(
			Option.some("AI detected potential print shift. (0500-8099)"),
		)
	})

	it("shows a code with no sentence as the code", () => {
		expect(failureReasonOf("failed", [unknown])).toEqual(Option.some("Printer code 0700-8001"))
	})

	it("lists the newest fault first", () => {
		expect(failureReasonOf("failed", [unknown, shift])).toEqual(
			Option.some("AI detected potential print shift. (0500-8099) · Printer code 0700-8001"),
		)
	})

	it("says the owner cancelled, whatever else was listed", () => {
		expect(failureReasonOf("cancelled", [shift])).toEqual(Option.some("Cancelled by the owner"))
	})
})
