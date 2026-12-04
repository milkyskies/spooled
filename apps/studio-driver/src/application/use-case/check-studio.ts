import { Effect, Option } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import {
	type CommandError,
	driverCrashed,
	type Failure,
	toFailure,
} from "../../domain/models/failure"
import type { ControlPresence, Controls, Health } from "../../domain/models/health"
import { StudioLock } from "../../domain/repositories/command-store"
import { findSlotButton } from "../../domain/services/ams-slots"
import { AppControls } from "../../domain/services/app-controls"
import { CuaDriver, type DriverError } from "../../domain/services/cua-driver"
import { PrintFiles } from "../../domain/services/print-file"
import { readPrinterName, type TextLine } from "../../domain/services/screen-text"
import { findSpeedButton, findTemperatureFields } from "./device-settings"
import { keepCameraStopped } from "./keep-camera-stopped"
import { openDevicePage, studioBundleId } from "./open-device-page"
import { importMenu, managerMenu } from "./presets"

const presence = (found: Option.Option<unknown>): ControlPresence =>
	Option.isSome(found) ? "found" : "missing"

const noControls: Controls = {
	pause: "missing",
	resume: "missing",
	stop: "missing",
	print: "missing",
	presets: "missing",
	slots: "missing",
	fan: "missing",
	speed: "missing",
	temperatures: "missing",
	load: "missing",
	unload: "missing",
}

// Pause and Resume are one Studio button whose label follows the print, so both controls are found when it shows either label. The slots are found in the tree, because Vision cannot read the AMS slot names.
export const findControls = (
	elements: ReadonlyArray<AxElement>,
	studioInstalled: boolean,
	presetMenus: boolean,
	// Kept for the callers; the slots no longer come from the screenshot's text.
	_lines: ReadonlyArray<TextLine>,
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
		slots: presence(
			Option.orElse(findSlotButton(elements, "A1"), () => findSlotButton(elements, "Ext")),
		),
		fan: presence(
			Option.orElse(findButton(elements, "Fan"), () => findButton(elements, "Air Management")),
		),
		speed: presence(findSpeedButton(elements)),
		temperatures: findTemperatureFields(elements).size === 4 ? "found" : "missing",
		load: presence(findButton(elements, "Load")),
		unload: presence(findButton(elements, "Unload")),
	}
}

// Both preset commands start from these menu items, and System Events finds them without opening a menu. A missing permission is not a missing menu, so it fails the check instead.
const hasPresetMenus = (pid: number) =>
	AppControls.use((controls) =>
		Effect.all([controls.hasMenuItem(pid, importMenu), controls.hasMenuItem(pid, managerMenu)]),
	).pipe(
		Effect.map(([importFound, managerFound]) => importFound && managerFound),
		Effect.catchTag("DriverError", (error) =>
			Effect.logWarning(`Studio's preset menus could not be read: ${error.reason}`).pipe(
				Effect.as(false),
			),
		),
	)

const unseen = (studio: Health["studio"], failure: Option.Option<Failure>): Health => ({
	studio,
	signedIn: false,
	printer: Option.none(),
	controls: noControls,
	camera: "unknown",
	failure,
})

// The failure goes into the answer and the log, so a check that could not look is never mistaken for a Studio that is signed out.
const failedCheck = (studio: Health["studio"], error: CommandError | DriverError) => {
	const failure = toFailure(
		error._tag === "DriverError"
			? driverCrashed("cua-driver could not check Studio", { cuaDriver: error.reason })
			: error,
	)

	return Effect.logWarning(`The self-check could not see Studio: ${failure.message}`, failure).pipe(
		Effect.as(unseen(studio, Option.some(failure))),
	)
}

// Opens the Device tab, stops its Camera panel, and reports which controls it finds without pressing any. The printer's name is drawn by Studio and read from the same screenshot. Studio shows a printer on that page only to a signed-in account, so a printer name stands for being signed in.
const lookAtStudio = (pid: number) =>
	Effect.gen(function* () {
		yield* CuaDriver.use((driver) => driver.checkAccess)

		const page = yield* openDevicePage
		const { camera, lines } = yield* keepCameraStopped(page)
		const printer = readPrinterName(lines)

		return {
			studio: "running",
			signedIn: Option.isSome(printer),
			printer,
			controls: findControls(
				page.elements,
				yield* PrintFiles.use((files) => files.studioInstalled),
				yield* hasPresetMenus(pid),
				lines,
			),
			camera,
			failure: Option.none(),
		} satisfies Health
	})

export const checkStudio = Effect.gen(function* () {
	const pid = yield* CuaDriver.use((driver) => driver.findRunningApp(studioBundleId))

	if (Option.isNone(pid)) return unseen("missing", Option.none())

	return yield* lookAtStudio(pid.value).pipe(Effect.catch((error) => failedCheck("running", error)))
}).pipe(
	Effect.catch((error) => failedCheck("missing", error)),
	(effect) => StudioLock.use((lock) => lock.withStudio(effect)),
)
