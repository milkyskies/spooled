import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { decodeAmsUnits } from "./ams-unit-report"

// The two units of the X2D fixture of ha-bambulab, with the humidity percentage in humidity_raw and the one-to-five index in humidity.
const idle = {
	ams: {
		ams: [
			{
				id: "0",
				humidity: "1",
				humidity_raw: "39",
				info: "11001E03",
				temp: "33.9",
				dry_time: 0,
				dry_setting: { dry_duration: -1, dry_filament: "", dry_temperature: -1 },
			},
			{ id: "128", humidity: "1", humidity_raw: "52", info: "10002E04", temp: "26.1" },
		],
	},
}

describe("decodeAmsUnits", () => {
	it("reads the humidity percentage of each unit and never the index", () => {
		expect(decodeAmsUnits(idle)).toEqual(
			Option.some([
				{ unit: "ams1", humidityPercent: 39, dryPhase: "off", dryMinutesLeft: 0 },
				{ unit: "amsht1", humidityPercent: 52, dryPhase: "off" },
			]),
		)
	})

	it("gives a unit that sends only the index no humidity", () => {
		const report = decodeAmsUnits({ ams: { ams: [{ id: "0", humidity: "3" }] } })

		expect(report).toEqual(Option.some([{ unit: "ams1" }]))
	})

	it("reads the phase from bits 4 to 7 of info, with the time left and the set temperature", () => {
		const report = decodeAmsUnits({
			ams: {
				ams: [
					{
						id: 1,
						humidity_raw: 21,
						info: "00000021",
						dry_time: 312,
						dry_setting: { dry_temperature: 70, dry_duration: 8 },
					},
				],
			},
		})

		expect(report).toEqual(
			Option.some([
				{
					unit: "ams2",
					humidityPercent: 21,
					dryPhase: "drying",
					dryMinutesLeft: 312,
					dryTemperature: 70,
				},
			]),
		)
	})

	it("reads the cooling, stopping and fault phases", () => {
		const phaseOf = (info: string) =>
			Option.flatMap(decodeAmsUnits({ ams: { ams: [{ id: "0", info }] } }), ([unit]) =>
				Option.fromNullishOr(unit?.dryPhase),
			)

		expect(phaseOf("31")).toEqual(Option.some("cooling"))
		expect(phaseOf("41")).toEqual(Option.some("stopping"))
		expect(phaseOf("51")).toEqual(Option.some("error"))
		expect(phaseOf("61")).toEqual(Option.some("heaterOutOfControl"))
		expect(phaseOf("71")).toEqual(Option.none())
	})

	it("skips a unit it cannot name and a message that lists none", () => {
		expect(decodeAmsUnits({ ams: { ams: [{ id: "9", humidity_raw: "30" }] } })).toEqual(
			Option.none(),
		)
		expect(decodeAmsUnits({ gcode_state: "IDLE" })).toEqual(Option.none())
	})

	it("drops a humidity outside 0 to 100", () => {
		expect(decodeAmsUnits({ ams: { ams: [{ id: "0", humidity_raw: "250" }] } })).toEqual(
			Option.some([{ unit: "ams1" }]),
		)
	})
})
