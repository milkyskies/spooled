import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { findControls } from "../application/use-case/check-studio"
import { findButton, findTab, parseAxTree } from "../domain/models/ax-element"

const converter = fileURLToPath(new URL("../../linux/helper/ax_tree.py", import.meta.url))
const fixture = (name: string) =>
	fileURLToPath(new URL(`../../fixtures/linux/${name}`, import.meta.url))

const python = spawnSync("python3", ["--version"]).status === 0

// The helper writes Studio's AT-SPI tree in cua-driver's format. These run its converter over the dumps saved on ceres.
const convert = (dump: string) => {
	const result = spawnSync("python3", ["-I", converter, fixture(dump), "Untitled"], {
		encoding: "utf8",
	})

	expect(result.stderr).toBe("")

	return parseAxTree(result.stdout)
}

describe.skipIf(!python)("Studio's AT-SPI tree in cua-driver's format", () => {
	it("finds Stop by its description on the Device page, greyed out with no printer", () => {
		const elements = convert("device-signed-out.atspi.json")
		const stop = findButton(elements, "Stop")

		expect(Option.isSome(stop)).toBe(true)
		expect(Option.map(stop, (button) => button.disabled)).toEqual(Option.some(true))
	})

	it("finds the Device tab by its description, and the tab bar before anything else", () => {
		const elements = convert("device-signed-out.atspi.json")

		expect(Option.flatMap(findTab(elements, "Device"), (tab) => tab.index)).toEqual(Option.some(7))
		expect(Option.flatMap(findTab(elements, "Home"), (tab) => tab.index)).toEqual(Option.some(6))
	})

	// A greyed-out Pause is an unlabelled button on Linux, so /health reports Pause and Resume missing while the printer is idle.
	it("reports Pause and Resume missing while Pause is greyed out, and Stop found", () => {
		const controls = findControls(convert("device-signed-out.atspi.json"), true, false, [])

		expect(controls.stop).toBe("found")
		expect(controls.pause).toBe("missing")
		expect(controls.resume).toBe("missing")
	})

	it("leaves out the hidden pages, so the Home page lists no Stop and the Device page no Reload", () => {
		expect(Option.isNone(findButton(convert("home-signed-out.atspi.json"), "Stop"))).toBe(true)
		expect(Option.isNone(findButton(convert("device-signed-out.atspi.json"), "Reload"))).toBe(true)
	})

	it("keeps each line in the shape parseAxTree reads, with a window first", () => {
		const elements = convert("device-signed-out.atspi.json")

		expect(elements[1]?.role).toBe("AXWindow")
		expect(elements.find((element) => Option.contains(element.value, "Camera"))?.role).toBe(
			"AXStaticText",
		)
	})
})
