import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { AmsUnitName } from "../models/ams-unit"
import { applyUnitReports } from "./ams-units"

const ams1 = AmsUnitName.make("ams1")
const ams2 = AmsUnitName.make("ams2")

describe("applyUnitReports", () => {
	it("keeps the fields a later report leaves out", () => {
		const first = applyUnitReports([], [{ unit: ams1, humidityPercent: 40, dryPhase: "off" }])
		const second = applyUnitReports(first, [{ unit: ams1, humidityPercent: 38 }])

		expect(second).toHaveLength(1)
		expect(second[0]?.humidityPercent).toEqual(Option.some(38))
		expect(second[0]?.dryPhase).toEqual(Option.some("off"))
	})

	it("lists the units by name", () => {
		const units = applyUnitReports([], [{ unit: ams2 }, { unit: ams1 }])

		expect(units.map(({ unit }) => unit)).toEqual(["ams1", "ams2"])
	})
})
