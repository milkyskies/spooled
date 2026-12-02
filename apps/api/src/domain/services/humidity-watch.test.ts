import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { AmsUnitName, AmsUnitReading, type DryPhase } from "../models/ams-unit"
import { noHumidityWatch, watchHumidity } from "./humidity-watch"

const ams1 = AmsUnitName.make("ams1")

const reading = (humidityPercent: number, dryPhase: DryPhase = "off") =>
	new AmsUnitReading({
		unit: ams1,
		humidityPercent: Option.some(humidityPercent),
		dryPhase: Option.some(dryPhase),
		dryMinutesLeft: Option.none(),
		dryTemperature: Option.none(),
	})

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 2, 0, minutes))
const limit = Option.some(20)

describe("watchHumidity", () => {
	it("reports a unit that stayed above the limit for fifteen minutes", () => {
		const [first, early] = watchHumidity(noHumidityWatch, [reading(41)], limit, at(0))
		const [second, wet] = watchHumidity(first, [reading(41)], limit, at(15))

		expect(early).toEqual([])
		expect(wet).toEqual([{ unit: ams1, percent: 41, since: at(0), minutes: 15 }])
		expect(second.get(ams1)).toEqual(at(0))
	})

	it("starts over once the unit reads at the limit", () => {
		const [first] = watchHumidity(noHumidityWatch, [reading(41)], limit, at(0))
		const [dry] = watchHumidity(first, [reading(20)], limit, at(10))
		const [again, wet] = watchHumidity(dry, [reading(41)], limit, at(20))

		expect(dry.size).toBe(0)
		expect(wet).toEqual([])
		expect(again.get(ams1)).toEqual(at(20))
	})

	it("does not watch a unit that heats, and forgets its earlier wait", () => {
		const [first] = watchHumidity(noHumidityWatch, [reading(41)], limit, at(0))
		const [heating, wet] = watchHumidity(first, [reading(41, "cooling")], limit, at(20))

		expect(heating.size).toBe(0)
		expect(wet).toEqual([])
	})

	it("watches nothing without a limit or a humidity", () => {
		const [watch, wet] = watchHumidity(noHumidityWatch, [reading(90)], Option.none(), at(0))

		expect(watch.size).toBe(0)
		expect(wet).toEqual([])
	})
})
