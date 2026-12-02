import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { PrinterEvent } from "../../domain/models/printer-report"
import { decodeReport } from "./report"

const statusOf = (print: Record<string, unknown>) => {
	const event = decodeReport(JSON.stringify({ print: { command: "push_status", ...print } }))

	if (Option.isNone(event) || !PrinterEvent.$is("Reported")(event.value)) {
		throw new Error("not a report")
	}

	return event.value.status
}

describe("the live details of a report", () => {
	it("reads the stage, the heaters, the door and the fans", () => {
		expect(
			statusOf({
				stg_cur: 7,
				nozzle_temper: 184.5,
				nozzle_target_temper: 220,
				bed_temper: "55",
				bed_target_temper: 60,
				chamber_temper: 31,
				home_flag: 2 ** 23 + 5,
				cooling_fan_speed: "15",
				big_fan1_speed: "0",
				big_fan2_speed: "8",
			}),
		).toMatchObject({
			stage: 7,
			nozzleTemp: 184.5,
			nozzleTarget: 220,
			bedTemp: 55,
			bedTarget: 60,
			chamberTemp: 31,
			doorOpen: true,
			partFan: 100,
			auxFan: 0,
			chamberFan: 53,
		})
	})

	it("reads a closed door from a status number without the door bit", () => {
		expect(statusOf({ home_flag: 2 ** 22 }).doorOpen).toBe(false)
	})

	it("leaves out a heater the report does not carry, instead of reading zero", () => {
		const status = statusOf({ mc_percent: 5 })

		expect(status.nozzleTemp).toBeUndefined()
		expect(status.doorOpen).toBeUndefined()
	})

	it.each([-80, 900])("ignores a nozzle reading of %s degrees as garbage", (degrees) => {
		expect(statusOf({ nozzle_temper: degrees }).nozzleTemp).toBeUndefined()
	})
})
