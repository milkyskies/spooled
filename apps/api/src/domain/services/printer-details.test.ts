import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { detailsOf } from "./printer-reading"

describe("the details of a report", () => {
	const heating = {
		stage: 7,
		nozzleTemp: 150,
		nozzleTarget: 220,
		bedTemp: 60,
		chamberTemp: 31,
		doorOpen: false,
		partFan: 0,
	}

	it("names the stage and pairs each heater with its target", () => {
		expect(detailsOf(heating, "printing")).toMatchObject({
			stage: Option.some("Heating the nozzle"),
			nozzle: Option.some({ current: 150, target: Option.some(220) }),
			bed: Option.some({ current: 60, target: Option.none() }),
			chamber: Option.some({ current: 31, target: Option.none() }),
			doorOpen: Option.some(false),
			fans: [{ name: "Part cooling", percent: 0 }],
		})
	})

	it("hides a stage left over once the printer rests", () => {
		expect(detailsOf(heating, "finished").stage).toEqual(Option.none())
		expect(detailsOf(heating, "idle").stage).toEqual(Option.none())
	})

	it("leaves what was never reported unknown instead of zero", () => {
		expect(detailsOf({}, "printing")).toMatchObject({
			stage: Option.none(),
			nozzle: Option.none(),
			doorOpen: Option.none(),
			fans: [],
		})
	})

	it("names the speed, the light and the slot feeding each nozzle", () => {
		const details = detailsOf(
			{
				speedLevel: 4,
				chamberLightOn: true,
				leftNozzle: { current: 180, target: 210, trayCode: 0x8000 },
				rightNozzle: { current: 25, target: 0, trayCode: 0x00ff },
			},
			"printing",
		)

		expect(details).toMatchObject({
			speed: Option.some("ludicrous"),
			lightOn: Option.some(true),
			leftNozzle: Option.some({
				current: 180,
				target: Option.some(210),
				slot: Option.some("amsht1-1"),
			}),
			rightNozzle: Option.some({ current: 25, target: Option.some(0), slot: Option.none() }),
		})
	})
})
