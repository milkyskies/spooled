import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { strToU8, zipSync } from "fflate"
import type { PrintFile } from "../../domain/models/finished-print"
import { printedPlate, readPrintedPlate } from "../../domain/services/slice-info"
import { printFilePaths } from "./print-file-paths"

const file = (fields: Partial<PrintFile>): PrintFile => ({
	url: Option.none(),
	gcodeFile: Option.some("/data/Metadata/plate_1.gcode"),
	subtaskName: Option.some("clip"),
	plateIndex: Option.some(1),
	runFirstSeenAt: Option.none(),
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
	const plates = [{ index: 2, filaments: [], seconds: Option.none() }]

	it("refuses a file that holds another plate than the one printed", () => {
		expect(printedPlate(plates, Option.some(1))).toEqual(Option.none())
	})

	it("says whether a failure puts in doubt which plate ran", () => {
		const archive = (index: ReadonlyArray<number>) =>
			zipSync({
				"Metadata/slice_info.config": strToU8(
					`<config>${index.map((n) => `<plate><metadata key="index" value="${n}"/></plate>`).join("")}</config>`,
				),
			})
		const kindOf = (bytes: Uint8Array, plateIndex: Option.Option<number>) =>
			Result.mapError(readPrintedPlate("/clip.3mf", bytes, plateIndex), ({ kind }) => kind)

		expect(kindOf(archive([2]), Option.some(1))).toEqual(Result.fail("plate-in-doubt"))
		expect(kindOf(archive([1, 2]), Option.none())).toEqual(Result.fail("plate-in-doubt"))
		expect(kindOf(archive([]), Option.some(1))).toEqual(Result.fail("unread"))
		expect(kindOf(strToU8("no archive"), Option.some(1))).toEqual(Result.fail("unread"))
	})

	it("takes the only plate when the printer gave no plate number", () => {
		expect(printedPlate(plates, Option.none())).toEqual(Option.some(plates[0]))
	})
})
