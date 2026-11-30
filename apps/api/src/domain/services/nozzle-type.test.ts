import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { decodeNozzleType } from "./nozzle-type"

describe("decodeNozzleType", () => {
	it.each([
		["HS00", "standard", "Stainless steel"],
		["HS01", "standard", "Hardened steel"],
		["HA05", "standard", "Tungsten carbide"],
		["HX01", "standard", "Hardened steel"],
		["HH01", "high_flow", "Hardened steel"],
		["HE05-0.6", "high_flow", "Tungsten carbide"],
		["HB01", "e3d_high_flow", "Hardened steel"],
	])("places %s", (code, flow, material) => {
		expect(decodeNozzleType(code)).toEqual(Option.some({ flow, material }))
	})

	it.each(["", "N/A", "HS", "HS02", "HQ01", "HU01", "HT01", "ZS01", "hardened_steel"])(
		"leaves %s unplaced",
		(code) => {
			expect(decodeNozzleType(code)).toEqual(Option.none())
		},
	)
})
