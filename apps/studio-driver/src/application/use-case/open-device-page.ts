import { Effect, Option } from "effect"
import { type AxElement, findButton, parseAxTree } from "../../domain/models/ax-element"
import { controlMissing, studioMissing } from "../../domain/models/failure"
import { pickMainWindow, type StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { clickPoint, findDeviceTab } from "../../domain/services/screen-text"

export const studioBundleId = "com.bambulab.bambu-studio"

export type DevicePage = {
	readonly pid: number
	readonly window: StudioWindow
	readonly elements: ReadonlyArray<AxElement>
}

// Pause and Stop may be hidden while the printer rests, but Fan, Load and Unload show in every state.
const deviceLabels = ["Pause", "Resume", "Stop", "Fan", "Load", "Unload"]

const showsDevicePage = (elements: ReadonlyArray<AxElement>) =>
	deviceLabels.some((label) => Option.isSome(findButton(elements, label)))

export const readElements = (pid: number, windowId: number) =>
	CuaDriver.use((driver) => driver.windowTree(pid, windowId)).pipe(Effect.map(parseAxTree))

// Finds Studio's main window and makes sure it shows the Device page, clicking the Device tab when it does not.
export const openDevicePage = Effect.gen(function* () {
	const driver = yield* CuaDriver
	const reader = yield* TextReader
	const timing = yield* DriverTiming
	const pid = yield* driver.findRunningApp(studioBundleId)

	if (Option.isNone(pid)) return yield* studioMissing("Bambu Studio is not running")

	const window = pickMainWindow(yield* driver.listWindows(pid.value))

	if (Option.isNone(window)) return yield* studioMissing("Bambu Studio has no main window open")

	const page = { pid: pid.value, window: window.value }
	const elements = yield* readElements(page.pid, page.window.window_id)

	if (showsDevicePage(elements)) return { ...page, elements }

	if (!page.window.is_on_screen)
		return yield* studioMissing(
			"Studio's window is minimised or hidden, so the Device tab cannot be opened",
			"Show Studio's main window on the Mac's screen",
		)

	const screenshot = yield* driver.screenshot(page.window.window_id)
	const tab = findDeviceTab(yield* reader.read(screenshot.png), screenshot)

	if (Option.isNone(tab))
		return yield* controlMissing("The Device tab cannot be found in Studio's window")

	const point = clickPoint(tab.value)

	yield* driver.clickAt(page.pid, page.window.window_id, point.x, point.y)
	yield* Effect.sleep(timing.settle)

	const opened = yield* readElements(page.pid, page.window.window_id)

	if (!showsDevicePage(opened))
		return yield* studioMissing(
			"Studio did not open the Device tab, or it shows no printer",
			"Open Studio's Device tab and select the printer talos",
		)

	return { ...page, elements: opened }
})
