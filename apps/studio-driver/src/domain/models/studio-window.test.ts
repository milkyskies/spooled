import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { pickMainWindow, type StudioWindow } from "./studio-window"

const window = (
	window_id: number,
	title: string,
	extra: Partial<StudioWindow> = {},
): StudioWindow => ({
	window_id,
	title,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 1918, height: 1050 },
	...extra,
})

const idOf = (windows: ReadonlyArray<StudioWindow>) =>
	Option.map(pickMainWindow(windows), (main) => main.window_id)

describe("Studio's main window", () => {
	it("is the titled window, as before", () => {
		expect(idOf([window(1, "Untitled"), window(2, "Send print job")])).toEqual(Option.some(1))
	})

	it("is never a dialog, even when the main window lost its title after a failed load, as on Linux on 2026-12-11", () => {
		const windows = [
			window(0x400025, ""),
			window(0x44bcc0, "Warning", { dialog: true, bounds: { width: 439, height: 128 } }),
		]

		expect(idOf(windows)).toEqual(Option.some(0x400025))
	})

	it("is not an untitled window that is off screen", () => {
		expect(idOf([window(1, "", { is_on_screen: false })])).toEqual(Option.none())
	})

	it("prefers a titled window over an untitled one, as the Mac lists many untitled windows", () => {
		expect(
			idOf([window(1, "", { bounds: { width: 4000, height: 3000 } }), window(2, "Untitled")]),
		).toEqual(Option.some(2))
	})
})
