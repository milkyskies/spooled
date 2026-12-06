import { Duration, Effect, Option } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import {
	type CommandError,
	checkBusy,
	driverCrashed,
	type Failure,
	notConfirmed,
	toFailure,
} from "../../domain/models/failure"
import type { ControlPresence, Controls, Health, UnsavedPrompt } from "../../domain/models/health"
import { StudioLock } from "../../domain/repositories/command-store"
import { AppControls } from "../../domain/services/app-controls"
import { CuaDriver, type DriverError } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { PresetFiles } from "../../domain/services/preset-files"
import { PrintFiles } from "../../domain/services/print-file"
import {
	findFeedButton,
	findSlotsOnScreen,
	findSpeedLine,
	readPrinterName,
	type TextLine,
} from "../../domain/services/screen-text"
import { findHeaterRows, findSpeedButton, findTemperatureFields } from "./device-settings"
import { keepCameraStopped } from "./keep-camera-stopped"
import { openDevicePage, studioBundleId } from "./open-device-page"
import { importMenu, managerMenu } from "./presets"
import { findSlotButton } from "./slot-button"

const presence = (control: Option.Option<unknown>): ControlPresence =>
	Option.isSome(control) ? "found" : "missing"

const noControls: Controls = {
	pause: "missing",
	resume: "missing",
	stop: "missing",
	print: "missing",
	presets: "missing",
	slots: "missing",
	speed: "missing",
	temperatures: "missing",
	load: "missing",
	unload: "missing",
}

// On Linux the AMS slots, Load and Unload are painted, so they are found in the Device page's text.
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
	const drawnSlots = findSlotsOnScreen(lines)

	return {
		pause: presence(pauseResume),
		resume: presence(pauseResume),
		stop: presence(findButton(elements, "Stop")),
		print: studioInstalled ? "found" : "missing",
		presets: presetMenus ? "found" : "missing",
		slots:
			Option.isSome(
				findSlotButton(elements, "A1").pipe(Option.orElse(() => findSlotButton(elements, "Ext"))),
			) ||
			drawnSlots.has("A1") ||
			drawnSlots.has("Ext")
				? "found"
				: "missing",
		speed: presence(findSpeedButton(elements).pipe(Option.orElse(() => findSpeedLine(lines)))),
		temperatures:
			findTemperatureFields(elements).size === 4 || findHeaterRows(lines).size === 4
				? "found"
				: "missing",
		load: presence(
			findButton(elements, "Load").pipe(Option.orElse(() => findFeedButton(lines, "Load"))),
		),
		unload: presence(
			findButton(elements, "Unload").pipe(Option.orElse(() => findFeedButton(lines, "Unload"))),
		),
	}
}

// Both preset commands start from these menu items, and System Events finds them without opening a menu. A missing permission is not a missing menu, so it fails the check instead.
const hasPresetMenus = (pid: number) =>
	AppControls.use((controls) => controls.hasMenuItems(pid, [importMenu, managerMenu])).pipe(
		Effect.catchTag("DriverError", (error) =>
			Effect.logWarning(`Studio's preset menus could not be read: ${error.reason}`).pipe(
				Effect.as(false),
			),
		),
	)

const savedChoice = /"save_project_choise"\s*:\s*"([^"]*)"/u

// Reads Studio's config without writing it. A save_project_choise that is not empty is a remembered answer to the unsaved project prompt.
export const unsavedPromptOf = (conf: string): UnsavedPrompt => {
	const choice = savedChoice.exec(conf)?.[1]

	return choice === undefined || choice === "" ? "asks" : "remembered"
}

const readUnsavedPrompt = PresetFiles.use((files) => files.readStudioConfig).pipe(
	Effect.map(
		Option.match({
			onNone: (): UnsavedPrompt => "unknown",
			onSome: unsavedPromptOf,
		}),
	),
)

const unseen = (studio: Health["studio"], failure: Option.Option<Failure>): Health => ({
	studio,
	signedIn: false,
	printer: Option.none(),
	controls: noControls,
	camera: "unknown",
	unsavedPrompt: "unknown",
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
			unsavedPrompt: yield* readUnsavedPrompt,
			failure: Option.none(),
		} satisfies Health
	})

const look = Effect.gen(function* () {
	const pid = yield* CuaDriver.use((driver) => driver.findRunningApp(studioBundleId))

	if (Option.isNone(pid)) return unseen("missing", Option.none())

	return yield* lookAtStudio(pid.value).pipe(Effect.catch((error) => failedCheck("running", error)))
}).pipe(Effect.catch((error) => failedCheck("missing", error)))

// The check never queues behind a command for longer than lockWait, so a caller polling health hears Busy instead of timing out.
export const checkStudio = Effect.gen(function* () {
	const lock = yield* StudioLock
	const timing = yield* DriverTiming
	const health = yield* look.pipe(
		Effect.timeoutOrElse({
			duration: timing.healthTimeout,
			orElse: () =>
				failedCheck(
					"unknown",
					notConfirmed(
						`The self-check did not finish within ${Duration.toSeconds(timing.healthTimeout)} seconds`,
					),
				),
		}),
		lock.withStudioWithin(timing.lockWait),
	)

	return yield* Option.match(health, {
		onSome: Effect.succeed,
		onNone: () => failedCheck("unknown", checkBusy()),
	})
})
