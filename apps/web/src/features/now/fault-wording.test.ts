import { describe, expect, it } from "vitest"
import { faultWording } from "./fault-wording"

describe("faultWording", () => {
	it("says nothing for no fault", () => {
		expect(faultWording([])).toBeUndefined()
	})

	it("shows Bambu's sentence with the code the printer's screen shows", () => {
		expect(
			faultWording([{ code: "0500-8099", text: "AI detected potential print shift or collapse." }]),
		).toEqual({
			title: "AI detected potential print shift or collapse.",
			lines: ["Code 0500-8099"],
		})
	})

	it("shows a code with no text as the code, with a plain sentence", () => {
		expect(faultWording([{ code: "0500-8099", text: undefined }])).toEqual({
			title: "The printer reported a fault that spooled has no text for",
			lines: ["Code 0500-8099"],
		})
	})

	it("counts several faults and lists each", () => {
		expect(
			faultWording([
				{ code: "0500-8099", text: "Shift." },
				{ code: "0300-0100-0002-0001", text: undefined },
			]),
		).toEqual({
			title: "2 faults",
			lines: [
				"Shift. (0500-8099)",
				"The printer reported a fault that spooled has no text for (0300-0100-0002-0001)",
			],
		})
	})
})
