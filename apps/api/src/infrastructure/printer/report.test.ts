import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { decodeReport } from "./report"

const reported = (print: object) =>
	Option.map(
		decodeReport(JSON.stringify({ print: { command: "push_status", ...print } })),
		(event) => (event._tag === "Reported" ? event.status : undefined),
	)

describe("decodeReport", () => {
	it("reads the health messages the printer lists", () => {
		expect(reported({ hms: [{ attr: 83886336, code: 131073 }], print_error: 83919001 })).toEqual(
			Option.some(
				expect.objectContaining({
					hms: [{ attr: 83886336, code: 131073 }],
					printError: 83919001,
				}),
			),
		)
	})

	it("reads an empty list as no messages, and a missing one as unknown", () => {
		expect(reported({ hms: [] })).toEqual(Option.some(expect.objectContaining({ hms: [] })))
		expect(reported({})).toEqual(
			Option.some(expect.not.objectContaining({ hms: expect.anything() })),
		)
	})

	it("reads the chamber light from the light reports and leaves the other lights out", () => {
		const lights = (mode: string) => ({
			lights_report: [
				{ node: "work_light", mode: "flashing" },
				{ node: "chamber_light", mode },
			],
		})

		expect(reported(lights("on"))).toEqual(
			Option.some(expect.objectContaining({ chamberLight: true })),
		)
		expect(reported(lights("off"))).toEqual(
			Option.some(expect.objectContaining({ chamberLight: false })),
		)
		expect(reported({ lights_report: [{ node: "work_light", mode: "on" }] })).toEqual(
			Option.some(expect.not.objectContaining({ chamberLight: expect.anything() })),
		)
	})
})
