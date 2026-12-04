import { Effect, Option } from "effect"
import { type AxElement, findButton, findTab, parseAxTree } from "../../domain/models/ax-element"
import { controlMissing, studioMissing } from "../../domain/models/failure"
import { pickMainWindow, type StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { ScreenSession } from "../../domain/services/screen-session"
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

// On 2026-12-04, with the Mac's screen locked, Studio's accessibility answered every window as the application itself. The tree then nests the application in itself and lists no window.
const listsWindow = (elements: ReadonlyArray<AxElement>) =>
	elements.some((element) => element.role === "AXWindow")

const lockedScreen = () =>
	studioMissing(
		"The Mac's screen is locked, so macOS drops the clicks the driver sends to Studio",
		"Unlock the Mac's screen, or set it never to lock while the driver runs",
	)

const lostWindows = () =>
	studioMissing(
		"Studio's accessibility lists none of its windows, so the driver can neither read nor press anything in Studio",
		"Save the project in Studio, then quit Studio and open it again",
	)

export const readElements = (pid: number, windowId: number) =>
	CuaDriver.use((driver) => driver.windowTree(pid, windowId)).pipe(Effect.map(parseAxTree))

// Studio on Linux lists the Device tab in AT-SPI as a panel described "Device". On macOS the tab is drawn, and the driver reads the word "Device" along the top of a screenshot.
export const pressDeviceTab = (pid: number, window: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const tab = findTab(yield* readElements(pid, window.window_id), "Device").pipe(
			Option.flatMap((element) => element.index),
		)

		if (Option.isSome(tab)) return yield* driver.pressElement(pid, window.window_id, tab.value)

		const reader = yield* TextReader
		const screenshot = yield* driver.screenshot(window.window_id)
		const drawn = findDeviceTab(yield* reader.read(screenshot.png), screenshot)

		if (Option.isNone(drawn))
			return yield* controlMissing("The Device tab cannot be found in Studio's window")

		const point = clickPoint(drawn.value)

		yield* driver.clickAt(pid, window.window_id, point.x, point.y)
	})

// Finds Studio's main window and makes sure it shows the Device page, clicking the Device tab when it does not.
export const openDevicePage = Effect.gen(function* () {
	const driver = yield* CuaDriver
	const timing = yield* DriverTiming
	const pid = yield* driver.findRunningApp(studioBundleId)

	if (Option.isNone(pid)) return yield* studioMissing("Bambu Studio is not running")

	if (yield* ScreenSession.use((session) => session.isLocked)) return yield* lockedScreen()

	const window = pickMainWindow(yield* driver.listWindows(pid.value))

	if (Option.isNone(window)) return yield* studioMissing("Bambu Studio has no main window open")

	const page = { pid: pid.value, window: window.value }
	const elements = yield* readElements(page.pid, page.window.window_id)

	if (!listsWindow(elements)) return yield* lostWindows()

	if (showsDevicePage(elements)) return { ...page, elements }

	if (!page.window.is_on_screen)
		return yield* studioMissing(
			"Studio's window is minimised or hidden, so the Device tab cannot be opened",
			"Show Studio's main window on its screen: the Mac's, or display :77 on Linux",
		)

	yield* pressDeviceTab(page.pid, page.window)
	yield* Effect.sleep(timing.settle)

	const opened = yield* readElements(page.pid, page.window.window_id)

	if (!showsDevicePage(opened))
		return yield* studioMissing(
			"Studio did not open the Device tab, or it shows no printer",
			"Open Studio's Device tab and select the printer talos",
		)

	return { ...page, elements: opened }
})
