import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { readSlicedPlates } from "./slice-info"

const outsidePrint = new Uint8Array(
	readFileSync(
		new URL("../../infrastructure/printer/fixtures/outside-print.gcode.3mf", import.meta.url),
	),
)

describe("readSlicedPlates", () => {
	it("reads the filaments and the predicted seconds of a file sliced in Bambu Studio", () => {
		const plates = Result.getOrThrow(readSlicedPlates(outsidePrint))

		expect(plates).toEqual([
			{
				index: 1,
				filaments: [{ id: 1, grams: 4.63, type: "PETG", colour: "#000000FF" }],
				seconds: Option.some(1163),
			},
		])
	})
})
