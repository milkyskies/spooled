import { describe, expect, it } from "vitest"
import { isRefusedOnX2d, setupChangeText, slicedForText } from "./printer-setup"

describe("setupChangeText", () => {
	it("names the nozzle and both diameters", () => {
		expect(
			setupChangeText({ position: "left-nozzle", fittedDiameterMm: 0.4, neededDiameterMm: 0.6 }),
		).toBe("Left nozzle: 0.4 → 0.6 mm")
	})

	it("names both build plate types", () => {
		expect(
			setupChangeText({
				position: "bed",
				fittedBedType: "High Temp Plate",
				neededBedType: "Textured PEI Plate",
			}),
		).toBe("Build plate: High Temp Plate → Textured PEI Plate")
	})
})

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
