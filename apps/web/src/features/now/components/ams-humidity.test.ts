import { describe, expect, it } from "vitest"
import { dryingText, unitName } from "./ams-humidity"

const unit = (dryPhase: Parameters<typeof dryingText>[0]["dryPhase"], dryMinutesLeft?: number) => ({
	unit: "ams1",
	humidityPercent: 30,
	dryPhase,
	dryMinutesLeft,
	dryTemperature: undefined,
})

describe("dryingText", () => {
	it("says nothing for a unit at rest or one that never reported a phase", () => {
		expect(dryingText(unit("off"))).toBeUndefined()
		expect(dryingText(unit(undefined))).toBeUndefined()
	})

	it("shows the time left while drying", () => {
		expect(dryingText(unit("drying", 312))).toBe("Drying, 5 h 12 m left")
	})

	it("names the other phases", () => {
		expect(dryingText(unit("checking"))).toBe("Checking before drying")
		expect(dryingText(unit("cooling"))).toBe("Cooling after drying")
		expect(dryingText(unit("heaterOutOfControl"))).toBe("Heater out of control")
	})
})

describe("unitName", () => {
	it("writes the units as the AMS names them", () => {
		expect(unitName("ams2")).toBe("AMS 2")
		expect(unitName("amsht1")).toBe("AMS HT 1")
	})
})
