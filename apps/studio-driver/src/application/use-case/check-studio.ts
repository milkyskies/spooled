import { Effect, Option } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import type { ControlPresence, Controls, Health } from "../../domain/models/health"
import { StudioLock } from "../../domain/repositories/command-store"
import { AppControls } from "../../domain/services/app-controls"
import { CuaDriver } from "../../domain/services/cua-driver"
import { PrintFiles } from "../../domain/services/print-file"
import { readPrinterName, type TextLine } from "../../domain/services/screen-text"
import { keepCameraStopped } from "./keep-camera-stopped"
import { openDevicePage, studioBundleId } from "./open-device-page"
import { importMenu, managerMenu } from "./presets"
import { findSlotLabel } from "./slot-set"

const presence = (button: Option.Option<AxElement>): ControlPresence =>
	Option.isSome(button) ? "found" : "missing"

const noControls: Controls = {
	pause: "missing",
	resume: "missing",
	stop: "missing",
	print: "missing",
	presets: "missing",
	slots: "missing",
}

// Pause and Resume are one Studio button whose label follows the print, so both controls are found when it shows either label.
export const findControls = (
	elements: ReadonlyArray<AxElement>,
	studioInstalled: boolean,
	presetMenus: boolean,
	lines: ReadonlyArray<TextLine>,
): Controls => {
	const pauseResume = findButton(elements, "Pause").pipe(
		Option.orElse(() => findButton(elements, "Resume")),
	)

	return {
		pause: presence(pauseResume),
		resume: presence(pauseResume),
		stop: presence(findButton(elements, "Stop")),
		print: studioInstalled ? "found" : "missing",
		presets: presetMenus ? "found" : "missing",
		slots:
			Option.isSome(findSlotLabel(lines, "A1")) || Option.isSome(findSlotLabel(lines, "Ext"))
				? "found"
				: "missing",
	}
}

// Both preset commands start from these menu items, and System Events finds them without opening a menu.
const hasPresetMenus = (pid: number) =>
	AppControls.use((controls) =>
		Effect.all([controls.hasMenuItem(pid, importMenu), controls.hasMenuItem(pid, managerMenu)]),
	).pipe(
		Effect.map(([importFound, managerFound]) => importFound && managerFound),
		Effect.orElseSucceed(() => false),
	)

// The self-check: opens the Device tab, stops its Camera panel, and reports which controls it finds without pressing any. The printer's name is drawn by Studio and read from the same screenshot. Studio shows a printer on that page only to a signed-in account, so a printer name stands for being signed in.
export const checkStudio = Effect.gen(function* () {
	const driver = yield* CuaDriver
	const pid = yield* driver.findRunningApp(studioBundleId)

	if (Option.isNone(pid))
		return {
			studio: "missing",
			signedIn: false,
			printer: Option.none(),
			controls: noControls,
			camera: "unknown",
		} satisfies Health

	const page = yield* openDevicePage.pipe(Effect.option)

	if (Option.isNone(page))
		return {
			studio: "running",
			signedIn: false,
			printer: Option.none(),
			controls: noControls,
			camera: "unknown",
		} satisfies Health

	const { camera, lines } = yield* keepCameraStopped(page.value)
	const printer = readPrinterName(lines)

	return {
		studio: "running",
		signedIn: Option.isSome(printer),
		printer,
		controls: findControls(
			page.value.elements,
			yield* PrintFiles.use((files) => files.studioInstalled),
			yield* hasPresetMenus(pid.value),
			lines,
		),
		camera,
	} satisfies Health
}).pipe((effect) => StudioLock.use((lock) => lock.withStudio(effect)))
