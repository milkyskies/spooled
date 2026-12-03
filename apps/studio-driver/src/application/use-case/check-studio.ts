import { Effect, Option } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import type { ControlPresence, Controls, Health } from "../../domain/models/health"
import { StudioLock } from "../../domain/repositories/command-store"
import { CuaDriver, TextReader } from "../../domain/services/cua-driver"
import { readPrinterName } from "../../domain/services/screen-text"
import { type DevicePage, openDevicePage, studioBundleId } from "./open-device-page"

const presence = (button: Option.Option<AxElement>): ControlPresence =>
	Option.isSome(button) ? "found" : "missing"

const noControls: Controls = {
	pause: "missing",
	resume: "missing",
	stop: "missing",
	lamp: "missing",
}

// Pause and Resume are one Studio button whose label follows the print, so both controls are found when it shows either label.
export const findControls = (elements: ReadonlyArray<AxElement>): Controls => {
	const pauseResume = findButton(elements, "Pause").pipe(
		Option.orElse(() => findButton(elements, "Resume")),
	)

	return {
		pause: presence(pauseResume),
		resume: presence(pauseResume),
		stop: presence(findButton(elements, "Stop")),
		lamp: presence(findButton(elements, "Lamp")),
	}
}

// The printer's name is drawn by Studio, so it is read from a screenshot, which needs the window on screen.
const readPrinter = (page: DevicePage) =>
	Effect.gen(function* () {
		if (!page.window.is_on_screen) return Option.none<string>()

		const driver = yield* CuaDriver
		const reader = yield* TextReader
		const screenshot = yield* driver.screenshot(page.window.window_id)

		return readPrinterName(yield* reader.read(screenshot.png))
	})

// The self-check: opens the Device tab and reports which controls it finds. Studio shows a printer on that page only to a signed-in account, so a printer name stands for being signed in.
export const checkStudio = Effect.gen(function* () {
	const driver = yield* CuaDriver
	const pid = yield* driver.findRunningApp(studioBundleId)

	if (Option.isNone(pid))
		return {
			studio: "missing",
			signedIn: false,
			printer: Option.none(),
			controls: noControls,
		} satisfies Health

	const page = yield* openDevicePage.pipe(Effect.option)

	if (Option.isNone(page))
		return {
			studio: "running",
			signedIn: false,
			printer: Option.none(),
			controls: noControls,
		} satisfies Health

	const printer = yield* readPrinter(page.value)

	return {
		studio: "running",
		signedIn: Option.isSome(printer),
		printer,
		controls: findControls(page.value.elements),
	} satisfies Health
}).pipe((effect) => StudioLock.use((lock) => lock.withStudio(effect)))
