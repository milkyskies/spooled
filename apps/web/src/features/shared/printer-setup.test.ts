import { describe, expect, it } from "vitest"
import { isRefusedOnX2d, slicedForText } from "./printer-setup"

describe("slicedForText", () => {
	it("leaves out what is unknown", () => {
		expect(slicedForText({ nozzleDiameterMm: 0.4, bedType: undefined })).toBe("0.4 mm nozzle")
		expect(slicedForText({ nozzleDiameterMm: undefined, bedType: undefined })).toBeUndefined()
	})
})

describe("isRefusedOnX2d", () => {
	it("refuses the two types in the X2D's own list", () => {
		expect(isRefusedOnX2d("Cool Plate")).toBe(true)
		expect(isRefusedOnX2d("3D Effect Plate")).toBe(true)
		expect(isRefusedOnX2d("Textured PEI Plate")).toBe(false)
	})
})
