import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { PrintFile } from "../../domain/models/finished-print"
import { printFilePaths } from "./print-file-paths"
import { printedPlate } from "./slice-info"

const file = (fields: Partial<PrintFile>): PrintFile => ({
	url: Option.none(),
	gcodeFile: Option.some("/data/Metadata/plate_1.gcode"),
	subtaskName: Option.some("clip"),
	plateIndex: Option.some(1),
	...fields,
})

describe("printFilePaths", () => {
	it("tries only the file the printer named, as the FTP drive sees it", () => {
		const named = (url: string) => printFilePaths(file({ url: Option.some(url) }))

		expect(named("file:///media/usb0/cache/clip.gcode.3mf")).toEqual(["/cache/clip.gcode.3mf"])
		expect(named("ftp:///clip.gcode.3mf")).toEqual(["/clip.gcode.3mf"])
		// Internal storage is out of reach, and a file of the same name on the drive would be an older one.
		expect(named("brtc://emmc/clip")).toEqual([])
	})

	it("guesses from the print's name when no file was named", () => {
		expect(printFilePaths(file({}))).toEqual([
			"/clip.gcode.3mf",
			"/cache/clip.gcode.3mf",
			"/clip.3mf",
			"/cache/clip.3mf",
		])
	})
})

describe("printedPlate", () => {
	const plates = [{ index: 2, filaments: [] }]

	it("refuses a file that holds another plate than the one printed", () => {
		expect(printedPlate(plates, Option.some(1))).toEqual(Option.none())
	})

	it("takes the only plate when the printer gave no plate number", () => {
		expect(printedPlate(plates, Option.none())).toEqual(Option.some(plates[0]))
	})
})
