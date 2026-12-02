import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { failureReasonOf } from "./failure-reason"

const shift = { code: "0500-8099", text: Option.some("AI detected potential print shift.") }
const unknown = { code: "0700-8001", text: Option.none() }

describe("failureReasonOf", () => {
	it("lists the newest fault first", () => {
		expect(failureReasonOf("failed", [unknown, shift])).toEqual(
			Option.some("AI detected potential print shift. (0500-8099) · Printer code 0700-8001"),
		)
	})
})
