import { Effect, Option } from "effect"
import { findButton } from "../../domain/models/ax-element"
import type { FeedCommand } from "../../domain/models/command"
import { controlMissing, dialogOpen, printerRefused } from "../../domain/models/failure"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { findFeedButton, isGreyed } from "../../domain/services/screen-text"
import { StudioBackend } from "../../domain/services/studio-backend"
import { type DevicePage, readDevicePage, readElements } from "./open-device-page"
import { answerConfirmation, refuseOpenDialog } from "./press-control"
import { findSlot, pressSlot, settingTitle } from "./slot-button"
import { clickLine, waitGone } from "./studio-steps"

// Escape closes Materials Setting without sending anything, and the slot stays selected, as seen on the real Device tab.
const closeSetting = (pid: number, setting: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver

		yield* driver.pressKey(pid, "escape")

		if (Option.isNone(yield* waitGone(pid, setting)))
			return yield* dialogOpen(
				`Selecting the slot opened Studio's ${settingTitle}, and Escape did not close it`,
				"",
				`Close ${settingTitle} in Studio, then send the command again`,
			)
	})

const wordsFor = (command: FeedCommand) =>
	command.kind === "slot-load"
		? { label: "Load" as const, verb: "load" as const }
		: { label: "Unload" as const, verb: "unload" as const }

const lookOnDeviceTab = "Look at Studio's Device tab for why the printer does not take the command"

// The button as accessibility lists it on the Mac.
const pressListed = (command: FeedCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const { label } = wordsFor(command)
		const button = findButton(yield* readElements(page.pid, page.window.window_id), label)

		if (Option.isNone(button))
			return yield* controlMissing(`Studio's Device tab shows no ${label} button`)

		if (button.value.disabled)
			return yield* printerRefused(
				Option.match(button.value.help, {
					onNone: () => `Studio shows ${label} greyed out for ${command.slot}`,
					onSome: (help) => `Studio shows ${label} greyed out for ${command.slot}: ${help}`,
				}),
				lookOnDeviceTab,
			)

		yield* Option.match(button.value.index, {
			onSome: (index) => driver.pressElement(page.pid, page.window.window_id, index),
			onNone: () => controlMissing(`Studio's ${label} button cannot be pressed`),
		})
	})

// The painted button on Linux, which has no tooltip to quote, so a greyed one is known by its fill.
const pressDrawn = (command: FeedCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const { label } = wordsFor(command)
		const { screenshot, lines } = yield* readDevicePage(page.window)
		const button = findFeedButton(lines, label)

		if (Option.isNone(button))
			return yield* controlMissing(`Studio's Device tab shows no ${label} button`)

		if (isGreyed(screenshot.png, button.value))
			return yield* printerRefused(
				`Studio shows ${label} greyed out for ${command.slot}`,
				lookOnDeviceTab,
			)

		yield* clickLine(page.pid, page.window, button.value)
	})

// Selects the slot on the Device tab, then presses Load or Unload and answers any confirmation. Studio loads into the nozzle the slot's AMS feeds and offers no choice of nozzle. Succeeding means the press went through; only the printer's report shows the filament moved.
export const feedSlot = (command: FeedCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const { verb } = wordsFor(command)
		const { slotFinder } = yield* StudioBackend

		yield* refuseOpenDialog(page)

		const slot = yield* findSlot(page.pid, page.window, command.slot)

		if (Option.isNone(slot))
			return yield* controlMissing(`Studio's Device tab shows no slot ${command.slot}`)

		const setting = yield* pressSlot(page.pid, slot.value)

		if (Option.isSome(setting)) yield* closeSetting(page.pid, setting.value)

		yield* slotFinder === "tree" ? pressListed(command, page) : pressDrawn(command, page)

		yield* answerConfirmation(page.pid, page.window.window_id, verb)
	})
