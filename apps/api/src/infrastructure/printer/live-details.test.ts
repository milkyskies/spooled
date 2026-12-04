import { readFileSync } from "node:fs"
import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { PrinterEvent } from "../../domain/models/printer-report"
import { decodeReport } from "./report"

const fixture = (name: string): { print: Record<string, unknown> } =>
	JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"))

const statusOf = (print: Record<string, unknown>) => {
	const event = decodeReport(JSON.stringify({ print: { command: "push_status", ...print } }))

	if (Option.isNone(event) || !PrinterEvent.$is("Reported")(event.value)) {
		// biome-ignore lint/plugin: a thrown error is how a test helper fails the test.
		throw new Error("not a report")
	}

	return event.value.status
}

describe("the live details of a real X2D report", () => {
	const printing = fixture("x2d-printing").print
	const finished = fixture("x2d-finished").print

	it("reads a print in progress", () => {
		expect(statusOf(printing)).toMatchObject({
			full: true,
			gcodeState: "RUNNING",
			stage: 0,
			progress: 26,
			remainingMinutes: 71,
			layer: 21,
			totalLayers: 355,
			taskId: "1000000001",
			nozzleTemp: 250,
			nozzleTarget: 250,
			bedTemp: 75,
			bedTarget: 75,
			doorOpen: false,
		})
	})

	it("reads the chamber from the chamber temperature controller, because the report has no chamber_temper", () => {
		expect(printing).not.toHaveProperty("chamber_temper")
		expect(statusOf(printing).chamberTemp).toBe(40)
	})

	it("reads the fans as the percent the air duct reports, not the coarse fan steps", () => {
		expect(statusOf(printing)).toMatchObject({
			partFan: 60,
			leftAuxFan: 10,
			rightAuxFan: 10,
			exhaustFan: 80,
		})
	})

	it("reads the finished print: no stage, targets at zero", () => {
		expect(statusOf(finished)).toMatchObject({
			gcodeState: "FINISH",
			stage: -1,
			progress: 100,
			remainingMinutes: 0,
			nozzleTarget: 0,
			bedTarget: 0,
		})
	})

	it("reads the door from bit 23 of a negative status number", () => {
		const closed = -1066969897
		const open = closed + 2 ** 23

		expect(statusOf({ home_flag: closed }).doorOpen).toBe(false)
		expect(statusOf({ home_flag: open }).doorOpen).toBe(true)
	})

	it("leaves out a heater or fan the report does not carry, instead of reading zero", () => {
		const status = statusOf({ mc_percent: 5 })

		expect(status.nozzleTemp).toBeUndefined()
		expect(status.chamberTemp).toBeUndefined()
		expect(status.doorOpen).toBeUndefined()
		expect(status.partFan).toBeUndefined()
	})

	it.each([-80, 900])("ignores a nozzle reading of %s degrees as garbage", (degrees) => {
		expect(statusOf({ nozzle_temper: degrees }).nozzleTemp).toBeUndefined()
	})

	it("reads each nozzle of a dual nozzle printer, with the tray of the filament in it", () => {
		const status = statusOf({
			device: {
				extruder: {
					info: [
						{ id: 0, temp: (220 << 16) | 219, snow: 2 },
						{ id: 1, temp: (210 << 16) | 180, snow: 0xffff },
					],
				},
				ctc: { info: { temp: (45 << 16) | 38 } },
			},
		})

		expect(status).toMatchObject({
			rightNozzle: { current: 219, target: 220, trayCode: 2 },
			leftNozzle: { current: 180, target: 210, trayCode: 0xffff },
			chamberTemp: 38,
			chamberTarget: 45,
		})
	})

	it("reads the speed level and the chamber light", () => {
		expect(
			statusOf({
				spd_lvl: 3,
				lights_report: [
					{ node: "chamber_light", mode: "off" },
					{ node: "work_light", mode: "flashing" },
				],
			}),
		).toMatchObject({ speedLevel: 3, chamberLightOn: false })
	})
})
